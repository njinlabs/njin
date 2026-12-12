import {
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import z from "zod";
import * as realConfig from "../../src/core/runtime/config";

const loggerErrorCalls: unknown[] = [];
mock.module("../../src/modules/logger", () => ({
  default: () => ({
    error: (...args: unknown[]) => loggerErrorCalls.push(args),
  }),
}));

const serveWorkerCalls: unknown[] = [];
mock.module("../../src/core/runtime/worker", () => ({
  serveWorker: (app: unknown) => serveWorkerCalls.push(app),
}));

// Spread the real module's other exports (loadConfig, defineConfig, ...) — without
// --isolate, mock.module() replaces the module in a registry shared across the whole
// test run, so a partial mock here would otherwise break other files that import
// loadConfig from this same specifier.
const fakeConfig = { port: 5555, portExplicit: false };

mock.module("../../src/core/runtime/config", () => ({
  ...realConfig,
  getConfig: () => fakeConfig,
}));

const { UniqueConstraintError } = await import("../../src/core/model");
const { HttpError } = await import("../../src/core/http/http_error");
const { LinkTargetMissingError } = await import("../../src/core/db/contract");
const { default: elysia } = await import("../../src/modules/elysia");

elysia.init();
const app = elysia()
  .get("/boom-validation", () => "unreachable", {
    query: z.object({ n: z.coerce.number() }),
  })
  .get("/boom-unique", () => {
    throw new UniqueConstraintError("email", "a@a.com");
  })
  .get("/boom-link", () => {
    throw new LinkTargetMissingError("fk_post_author");
  })
  .get("/boom-http", () => {
    throw new HttpError(409, "Not published");
  })
  .get("/boom-generic", () => {
    throw new Error("boom");
  });

afterEach(() => {
  loggerErrorCalls.length = 0;
  serveWorkerCalls.length = 0;
  delete process.env.NJIN_WORKER;
});

describe("elysia() error handling", () => {
  it("maps a validation error to 422 with stripped error details", async () => {
    const res = await app.handle(
      new Request("http://localhost/boom-validation"),
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { message: string; errors: unknown[] };
    expect(body.message).toBe("Validation error");
    expect(Array.isArray(body.errors)).toBe(true);
  });

  it("maps a UniqueConstraintError to 409 with the offending field", async () => {
    const res = await app.handle(new Request("http://localhost/boom-unique"));
    expect(res.status).toBe(409);
    const body = (await res.json()) as { field: string };
    expect(body.field).toBe("email");
  });

  it("maps a link to a missing record to 422 without leaking the constraint", async () => {
    const res = await app.handle(new Request("http://localhost/boom-link"));
    expect(res.status).toBe(422);
    const text = await res.text();
    expect(text).toContain("linked record does not exist");
    expect(text).not.toContain("fk_post_author");
  });

  it("maps an HttpError to its own status and message", async () => {
    const res = await app.handle(new Request("http://localhost/boom-http"));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { message: string }).message).toBe(
      "Not published",
    );
    expect(loggerErrorCalls).toHaveLength(0);
  });

  it("maps any other error to 500 and logs it", async () => {
    const res = await app.handle(new Request("http://localhost/boom-generic"));
    expect(res.status).toBe(500);
    expect(loggerErrorCalls).toHaveLength(1);
  });
});

describe("elysia().spin", () => {
  it("listens on the configured port without binding a real socket", async () => {
    const result = await elysia.init();
    const listenSpy = spyOn(elysia(), "listen").mockImplementation(() =>
      elysia(),
    );
    try {
      await result.spin!();
      expect(listenSpy).toHaveBeenCalledWith(5555);
    } finally {
      listenSpy.mockRestore();
    }
  });

  it("routes to serveWorker() instead of listen() when NJIN_WORKER=1", async () => {
    process.env.NJIN_WORKER = "1";
    const result = await elysia.init();
    const listenSpy = spyOn(elysia(), "listen").mockImplementation(() =>
      elysia(),
    );
    try {
      await result.spin!();
      expect(listenSpy).not.toHaveBeenCalled();
      expect(serveWorkerCalls).toEqual([elysia()]);
    } finally {
      listenSpy.mockRestore();
    }
  });

  it("keeps the socket across a hot reload and answers with the new app", async () => {
    const { hot } = await import("../../src/core/runtime/hot");
    process.env.NJIN_HOT = "1";
    Object.assign(fakeConfig, { port: 0 });
    try {
      const first = await elysia.init();
      elysia().get("/which", () => "first");
      await first.spin!();
      const server = hot.server!;
      const url = `http://localhost:${server.port}/which`;
      expect(await (await fetch(url)).text()).toBe("first");

      // The code was reloaded: a new app, the same socket.
      const second = await elysia.init();
      elysia().get("/which", () => "second");
      await second.spin!();
      expect(hot.server).toBe(server);
      expect(await (await fetch(url)).text()).toBe("second");
    } finally {
      hot.server?.stop(true);
      hot.server = undefined;
      hot.app = undefined;
      delete process.env.NJIN_HOT;
      Object.assign(fakeConfig, { port: 5555 });
    }
  });

  describe("with the port taken", () => {
    // A real listener: a bind to a taken port does not fail everywhere, so the check connects.
    const taken = Bun.serve({ port: 0, fetch: () => new Response("x") });
    afterAll(() => taken.stop(true));

    it("moves to the next free port when the project did not choose one", async () => {
      Object.assign(fakeConfig, { port: taken.port, portExplicit: false });
      const warn = spyOn(console, "warn").mockImplementation(() => {});
      const result = await elysia.init();
      const listenSpy = spyOn(elysia(), "listen").mockImplementation(() =>
        elysia(),
      );
      try {
        await result.spin!();
        const [used] = listenSpy.mock.calls[0] as [number];
        expect(used).toBeGreaterThan(taken.port!);
        expect(warn).toHaveBeenCalledTimes(1);
      } finally {
        listenSpy.mockRestore();
        warn.mockRestore();
        Object.assign(fakeConfig, { port: 5555 });
      }
    });

    it("refuses to start when the project chose that port", async () => {
      Object.assign(fakeConfig, { port: taken.port, portExplicit: true });
      const result = await elysia.init();
      const listenSpy = spyOn(elysia(), "listen").mockImplementation(() =>
        elysia(),
      );
      try {
        await expect(result.spin!()).rejects.toThrow("already in use");
        expect(listenSpy).not.toHaveBeenCalled();
      } finally {
        listenSpy.mockRestore();
        Object.assign(fakeConfig, { port: 5555, portExplicit: false });
      }
    });
  });
});

// The session cookie goes along with requests from sibling subdomains (they are the same site), so
// CORS must never let another origin use it.
describe("elysia() CORS", () => {
  const origin = "https://blog.example.com";

  it("does not let another origin send or read with credentials", async () => {
    const preflight = await app.handle(
      new Request("https://www.example.com/boom-http", {
        method: "OPTIONS",
        headers: {
          origin,
          "access-control-request-method": "PUT",
          "access-control-request-headers": "x-requested-with",
        },
      }),
    );
    const read = await app.handle(
      new Request("https://www.example.com/boom-http", { headers: { origin } }),
    );

    for (const res of [preflight, read]) {
      expect(res.headers.get("access-control-allow-credentials")).toBeNull();
    }
  });

  it("still lets another origin call with its own Authorization header", async () => {
    const res = await app.handle(
      new Request("https://www.example.com/boom-http", {
        method: "OPTIONS",
        headers: {
          origin,
          "access-control-request-method": "GET",
          "access-control-request-headers": "authorization",
        },
      }),
    );

    expect(res.headers.get("access-control-allow-origin")).toBe(origin);
    expect(res.headers.get("access-control-allow-headers")).toContain(
      "authorization",
    );
  });
});
