import cors from "@elysia/cors";
import Elysia, { type AnyElysia, status, ValidationError } from "elysia";
import { LinkTargetMissingError } from "../core/db/contract";
import { HttpError } from "../core/http/http_error";
import { UniqueConstraintError } from "../core/model";
import { makeModule } from "../core/module";
import { getConfig } from "../core/runtime/config";
import { hot, isHot } from "../core/runtime/hot";
import {
  findFreePort,
  isPortInUse,
  PortInUseError,
  setListeningPort,
} from "../core/runtime/port";
import { setServer } from "../core/runtime/shutdown";
import { serveWorker } from "../core/runtime/worker";
import logger from "./logger";

// Elysia's query parser only understands object/record-shaped query schemas as a single
// JSON-encoded string — not the conventional bracket notation (`field[key]=value`,
// `field[key][op]=value`) that Axios/qs/jQuery produce by default. Parsed here, globally,
// before validation runs, so every route's Zod query schema "just works" with that notation
// without any per-route setup.
const BRACKET_KEY_RE = /^([^[\]]+)\[([^\]]+)\](?:\[([^\]]+)\])?$/;

export const injectBracketQuery = ({
  query,
  request,
}: {
  query: Record<string, unknown>;
  request: Request;
}) => {
  const params = new URL(request.url).searchParams;

  for (const [key, value] of params) {
    const match = BRACKET_KEY_RE.exec(key);
    if (!match) continue;

    const [, root, sub1, sub2] = match as unknown as [
      string,
      string,
      string,
      string | undefined,
    ];
    const existingRoot = query[root];
    const rootObj =
      typeof existingRoot === "object" && existingRoot !== null
        ? (existingRoot as Record<string, unknown>)
        : {};

    if (sub2) {
      const existingSub = rootObj[sub1];
      rootObj[sub1] = {
        ...(typeof existingSub === "object" && existingSub !== null
          ? (existingSub as Record<string, unknown>)
          : {}),
        [sub2]: value,
      };
    } else {
      rootObj[sub1] = value;
    }

    query[root] = rootObj;
  }
};

// A taken port is never taken over silently. In development, when the project did not ask for a
// port, the next free one is used (the banner prints it); otherwise this stops with the reason.
const choosePort = async (): Promise<number> => {
  const { port, portExplicit } = getConfig();
  if (!(await isPortInUse(port))) return port;

  if (process.env.NODE_ENV !== "production" && !portExplicit) {
    const free = await findFreePort(port + 1);
    if (free !== undefined) {
      console.warn(`Port ${port} is in use, listening on ${free} instead.`);
      return free;
    }
  }

  throw new PortInUseError(
    port,
    portExplicit
      ? " Set another `port` in config.ts, or stop what uses it."
      : "",
  );
};

// Under `njin dev` the socket outlives a reload: it is opened once and hands every request to the
// app of the moment, which the new code replaces as soon as it is built. Until then the previous
// app keeps answering, so a browser never meets a closed port, and a reload that fails to build
// leaves the last working one in place.
const serveHot = async (app: AnyElysia) => {
  await app.modules;
  app.compile();

  hot.server ??= Bun.serve({
    ...(app.config.serve as object),
    port: await choosePort(),
    fetch: (request) => hot.app!.fetch(request),
  });

  hot.app = app;
  // What a handler reads as `server` (the client's address, for one).
  app.server = hot.server;
  setServer(hot.server);
  setListeningPort(hot.server.port);
};

const elysia = makeModule(() => {
  let app: AnyElysia;

  const fn = () => {
    return app;
  };

  fn.init = () => {
    app = new Elysia()
      // Any origin may call the API with its own Authorization header, but never with the
      // browser's session cookie: a sibling subdomain is the same site, so SameSite does not
      // stop it. The plugin allows credentials unless told otherwise.
      .use(
        cors({
          origin: () => true,
          credentials: false,
        }),
      )
      .onTransform({ as: "global" }, injectBracketQuery)
      .onError(({ error, code, request }) => {
        if (error instanceof ValidationError) {
          return status(422, {
            message: "Validation error",
            errors: (
              error.detail("") as {
                errors: { value: unknown; summary: string }[];
              }
            ).errors.map(({ value, summary, ...err }) => err),
          });
        }

        if (error instanceof UniqueConstraintError) {
          return status(409, {
            message: error.message,
            field: error.field,
          });
        }

        // A relation / file field holding an id that matches no record (SQL adapters enforce it).
        if (error instanceof LinkTargetMissingError) {
          return status(422, { message: error.message });
        }

        // Thrown by the model layer (e.g. publishing a record that does not exist).
        if (error instanceof HttpError) {
          return status(error.statusCode as 404, { message: error.message });
        }

        // An unmatched route (bots probing /wp-login.php etc.) is a plain 404, not a server error.
        if (code === "NOT_FOUND") {
          return status(404, { message: "Not Found" });
        }

        // Not every thrown value is an Error (plain objects, strings) — those reach Sentry as
        // a bare "Unknown error" with a stack pointing at the logger, so attach the request.
        logger().error(
          error,
          `[elysia] unhandled ${code} on ${request.method} ${new URL(request.url).pathname}`,
        );

        return status(500, {
          message: "Internal Server Error",
        });
      });

    return {
      // No startup log here — the CLI prints one consolidated banner after every
      // module has finished booting (src/core/runtime/banner.ts), instead of one line per module.
      // Worker mode (NJIN_WORKER=1, set by the generated `njin build:worker` entry) skips
      // the real socket entirely — requests arrive via postMessage() from a supervisor-owned
      // Worker thread instead (see src/core/runtime/worker.ts).
      spin: async () => {
        if (process.env.NJIN_WORKER === "1") {
          serveWorker(app);
        } else if (isHot()) {
          await serveHot(app);
        } else {
          app.listen(await choosePort());
          setServer(app.server);
          setListeningPort(app.server?.port);
        }
      },
    };
  };

  return fn;
});

export default elysia;
