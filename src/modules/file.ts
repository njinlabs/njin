import { resolve } from "node:path";
import Elysia, { status } from "elysia";
import moment from "moment";
import z from "zod";
import { resolveSafePath } from "../core/http/path_guard";
import { type CreateOptions, OWNER_FIELD } from "../core/model";
import { makeModule } from "../core/module";
import { getConfig } from "../core/runtime/config";
import auth from "./auth";
import db from "./db";
import elysia from "./elysia";
import { getGuard } from "./guard";

export type FileUpload<Meta> = {
  id: string;
  name: string;
  size: number;
  type: string;
  meta: z.infer<Meta>;
  url: string;
  createdAt: string;
  updatedAt: string;
};

export interface FileAdapter<Meta> {
  write: (
    file: File,
  ) => Promise<Omit<FileUpload<Meta>, "id" | "createdAt" | "updatedAt">>;
  unlink: (file: FileUpload<Meta>) => Promise<void>;
  meta: Meta;
  // Only set by filesystem-backed adapters — tells this module where to serve
  // /uploads/* from. Adapters like S3 serve files from their own public URL instead,
  // so they omit this and the static route below never gets mounted.
  dir?: string;
}

// Extensions a browser would execute or render as a document when served from the site's own
// origin. Filesystem adapters serve /uploads/* by extension from that origin, so these are refused
// on upload (same stance as the MCP upload allowlist) and, for files already on disk, served as
// inert downloads below.
const ACTIVE_CONTENT_EXT = new Set([
  "html",
  "htm",
  "xhtml",
  "shtml",
  "js",
  "mjs",
  "xml",
]);

const extensionsOf = (name: string) => name.toLowerCase().split(".").slice(1);

const hasActiveExt = (name: string) =>
  extensionsOf(name).some((ext) => ACTIVE_CONTENT_EXT.has(ext));

// Loaded on its own (not only by init) because a model that declares a file() field reads it while
// it is being defined: `njin check` imports the project's models without booting the app.
let fileModel: typeof import("../models/file")["default"] | undefined;
export const loadFileModel = async () =>
  (fileModel ??= (await import("../models/file")).default);

const file = makeModule(() => {
  // Set in init() once the file model is loaded — shared by the REST routes below and any
  // other caller (e.g. the MCP upload flow) so every path goes through the same adapter.
  let upload: (file: File, options?: CreateOptions) => Promise<unknown>;
  let remove: (id: string) => Promise<unknown>;

  const fn = () => ({
    model: fileModel as NonNullable<typeof fileModel>,
    upload,
    remove,
  });

  fn.init = async () => {
    // Before anything below imports the project models (getGuard does).
    const baseModel = await loadFileModel();

    type FileUploadCurrent = Awaited<ReturnType<typeof baseModel.create>>;

    // Resolves to a one-element array — that is the response shape of POST /api/file, which
    // the admin panel and the MCP upload flow already rely on.
    upload = async (file, options = {}) => [
      await db().insert(baseModel.def, {
        ...(await getConfig().adapters.file.write(file)),
        [OWNER_FIELD]: options.createdBy ?? null,
        createdAt: moment().toISOString(),
        updatedAt: moment().toISOString(),
      }),
    ];

    remove = async (id) => {
      const data = await db().remove(baseModel.def, id);
      if (!data) return null;

      await getConfig().adapters.file.unlink(
        data as unknown as FileUploadCurrent,
      );

      return data;
    };

    const guard = await getGuard();

    const controller = new Elysia({ prefix: "/api/file" })
      .use((await auth()).plugin)
      .get(
        "/",
        async ({ query: { search, page, limit, sort, order }, principal }) => {
          const gate = guard.gate(principal, baseModel);
          const result = await baseModel.read(
            gate.read({ search, page, limit, sort, order }),
          );

          return { ...result, data: gate.shapeAll(result.data) };
        },
        {
          auth: true,
          query: z.object({
            search: z.coerce.string().optional(),
            page: z.coerce.number().int().positive().default(1),
            limit: z.coerce.number().int().positive().max(100).default(20),
            sort: z.coerce.string().optional(),
            order: z.enum(["asc", "desc"]).default("asc"),
          }),
        },
      )
      .delete(
        "/:id",
        async ({ params, principal }) => {
          const gate = guard.gate(principal, baseModel);
          await gate.changing(params.id, "delete");

          const removed = await remove(params.id);
          return {
            data:
              typeof removed === "object" && removed !== null
                ? gate.echo(removed as Record<string, unknown>)
                : removed,
          };
        },
        {
          params: z.object({
            id: z.coerce.string(),
          }),
          auth: true,
        },
      )
      .post(
        "/",
        async ({ body, principal }) => {
          const owner = guard.gate(principal, baseModel).creating();

          // Only filesystem-backed adapters (dir set) serve uploads from this origin.
          if (getConfig().adapters.file.dir && hasActiveExt(body.file.name)) {
            return status(422, {
              message:
                "This file type can't be uploaded (HTML, JavaScript and XML run on the site's origin).",
            });
          }

          return { data: await upload(body.file, owner) };
        },
        {
          auth: true,
          body: z.object({
            file: z.file(),
          }),
        },
      );

    const adapterDir = getConfig().adapters.file.dir;

    if (adapterDir) {
      // resolve(), not join() — adapterDir is normally project-relative, but an
      // already-absolute dir must win outright rather than get nested under rootDir.
      const uploadsDir = resolve(getConfig().rootDir, adapterDir);

      const uploadsController = new Elysia().get(
        "/uploads/*",
        async ({ params }) => {
          // Elysia leaves wildcard params percent-encoded — decode before touching the filesystem.
          let decoded: string;
          try {
            decoded = decodeURIComponent(params["*"]);
          } catch {
            return new Response("Not Found", { status: 404 });
          }

          const requested = resolveSafePath(uploadsDir, decoded);
          if (!requested) return new Response("Not Found", { status: 404 });

          const file = Bun.file(requested);
          if (!(await file.exists()))
            return new Response("Not Found", { status: 404 });

          const headers: Record<string, string> = {
            "X-Content-Type-Options": "nosniff",
            // Anything that does render (SVG, legacy files) runs in an opaque origin without scripts.
            "Content-Security-Policy": "sandbox; default-src 'none'",
          };

          if (hasActiveExt(requested)) {
            headers["Content-Type"] = "application/octet-stream";
            headers["Content-Disposition"] = "attachment";
          }

          return new Response(file, { headers });
        },
      );

      elysia().use(controller).use(uploadsController);
    } else {
      elysia().use(controller);
    }

    return {};
  };

  return fn;
});

export default file;
