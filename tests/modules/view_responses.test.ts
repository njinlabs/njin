import { describe, expect, it, mock } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as realConfig from "../../src/core/runtime/config";
import * as realAnalyticsModule from "../../src/modules/analytics";
import * as realElysiaModule from "../../src/modules/elysia";
import { makeFakeElysia } from "../helpers/fake_elysia";

// Dev-mode (NODE_ENV !== "production") behaviour of SSR responses: security headers,
// caching, escaping of abort() messages and the dev error page. Own file for its own module
// registry — view.ts reads rootDir from getConfig() at init time.
mock.module("../../src/core/runtime/config", () => ({
  ...realConfig,
  getConfig: () => ({
    models: [],
    vars: [],
    helpers: [],
    adminPlugins: [],
    rootDir: process.cwd(),
  }),
}));

mock.module("vite", () => ({
  loadConfigFromFile: async () => undefined,
  searchForWorkspaceRoot: (root: string) => root,
  createServer: async () => ({
    listen: async () => {},
    printUrls: () => {},
    resolvedUrls: { local: ["http://localhost:5173/"] },
    close: async () => {},
  }),
}));

mock.module("../../src/modules/analytics", () => ({
  ...realAnalyticsModule,
  default: () => ({ track: async () => {} }),
  resolveClientIp: () => null,
}));

const fakeElysia = makeFakeElysia();
mock.module("../../src/modules/elysia", () => ({
  ...realElysiaModule,
  default: fakeElysia.fn,
}));

const {
  default: view,
  htmlResponse,
  renderErrorPage,
  renderHttpError,
} = await import("../../src/modules/view");
const { HttpError } = await import("../../src/core/http/http_error");

describe("htmlResponse()", () => {
  const req = (headers: Record<string, string> = {}, url = "http://x/") =>
    new Request(url, { headers });

  it("sets security headers and revalidating cache headers on a 200", async () => {
    const res = htmlResponse(req(), "<p>hi</p>");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(res.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'self'",
    );
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(res.headers.get("etag")).toMatch(/^W\/".+"$/);
    expect(await res.text()).toBe("<p>hi</p>");
  });

  it("lets shared caches store a static page, revalidating in browsers", () => {
    const plain = htmlResponse(req(), "a", 200, {}, {});
    expect(plain.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=86400, stale-while-revalidate=60",
    );
    const timed = htmlResponse(req(), "a", 200, {}, { revalidate: 30 });
    expect(timed.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=30, stale-while-revalidate=30",
    );
    expect(timed.headers.get("etag")).toMatch(/^W\/".+"$/);
  });

  it("gives the same body the same ETag and different bodies different ones", () => {
    const a = htmlResponse(req(), "a").headers.get("etag");
    expect(htmlResponse(req(), "a").headers.get("etag")).toBe(a);
    expect(htmlResponse(req(), "b").headers.get("etag")).not.toBe(a);
  });

  it("answers 304 with no body when If-None-Match matches", async () => {
    const etag = htmlResponse(req(), "a").headers.get("etag") as string;

    for (const header of [etag, `"other", ${etag}`, "*"]) {
      const res = htmlResponse(req({ "if-none-match": header }), "a");
      expect(res.status).toBe(304);
      expect(await res.text()).toBe("");
      expect(res.headers.get("etag")).toBe(etag);
    }
  });

  it("returns the full page when If-None-Match is stale", () => {
    const res = htmlResponse(req({ "if-none-match": 'W/"stale"' }), "a");
    expect(res.status).toBe(200);
  });

  it("never caches or ETags error pages", () => {
    const res = htmlResponse(req(), "<p>nope</p>", 404);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("etag")).toBeNull();
  });

  it("does not send HSTS in dev, even over https", () => {
    const res = htmlResponse(
      req({ "x-forwarded-proto": "https" }, "https://x/"),
      "a",
    );
    expect(res.headers.get("strict-transport-security")).toBeNull();
  });
});

describe("renderHttpError() escaping", () => {
  it("escapes the message and title in the built-in page", async () => {
    const html = await renderHttpError(
      { render: async () => "" } as never,
      mkdtempSync(join(tmpdir(), "njin-no-errors-")),
      new HttpError(404, '<img src=x onerror="alert(1)">'),
    );

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });
});

describe("renderErrorPage() escaping", () => {
  it("escapes message, stack, template and path", () => {
    const err = new Error("<b>boom</b>");
    err.stack = "<i>stack</i>";
    const html = renderErrorPage(err, "pages/<t>", "/<p>");

    expect(html).not.toContain("<b>boom");
    expect(html).not.toContain("<i>stack");
    expect(html).not.toContain("pages/<t>");
    expect(html).not.toContain("/<p>");
    expect(html).toContain("&lt;b&gt;boom&lt;/b&gt;");
  });
});

describe("page routes (dev)", () => {
  it("serves pages with headers, escapes abort() messages, and returns the dev page on a crash", async () => {
    const dir = mkdtempSync(join(tmpdir(), "njin-view-resp-"));
    const cwd = process.cwd();
    try {
      const pages = join(dir, "src", "views", "pages");
      mkdirSync(pages, { recursive: true });
      writeFileSync(join(pages, "ok.edge"), "<h1>ok</h1>");
      writeFileSync(join(pages, "gone.edge"), "{{ abort(404, query.q) }}");
      writeFileSync(join(pages, "boom.edge"), "{{ missing.deep.value }}");

      process.chdir(dir);
      await view.init();
      process.chdir(cwd);

      const app = fakeElysia.buildApp();

      const ok = await app.handle(new Request("http://localhost/ok"));
      expect(ok.status).toBe(200);
      expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
      expect(ok.headers.get("etag")).not.toBeNull();

      const cached = await app.handle(
        new Request("http://localhost/ok", {
          headers: { "if-none-match": ok.headers.get("etag") as string },
        }),
      );
      expect(cached.status).toBe(304);

      const gone = await app.handle(
        new Request(
          `http://localhost/gone?q=${encodeURIComponent("<script>alert(1)</script>")}`,
        ),
      );
      expect(gone.status).toBe(404);
      expect(gone.headers.get("cache-control")).toBe("no-store");
      const goneHtml = await gone.text();
      expect(goneHtml).not.toContain("<script>alert(1)");
      expect(goneHtml).toContain("&lt;script&gt;");

      const boom = await app.handle(new Request("http://localhost/boom"));
      expect(boom.status).toBe(500);
      expect(boom.headers.get("x-content-type-options")).toBe("nosniff");
      expect(await boom.text()).toContain("DEV MODE");
    } finally {
      process.chdir(cwd);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("request data in templates", () => {
  const withViews = async (
    files: Record<string, string>,
    run: (app: ReturnType<typeof fakeElysia.buildApp>) => Promise<void>,
  ) => {
    const dir = mkdtempSync(join(tmpdir(), "njin-view-request-"));
    const cwd = process.cwd();
    try {
      for (const [name, content] of Object.entries(files)) {
        const file = join(dir, "src", "views", name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content);
      }
      fakeElysia.controllers.length = 0;
      process.chdir(dir);
      await view.init();
      process.chdir(cwd);
      await run(fakeElysia.buildApp());
    } finally {
      process.chdir(cwd);
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const seen = "{{ params.id }} {{ query.q }} {{ request.path }}";

  it("reaches components, nested ones too, each request with its own", async () => {
    await withViews(
      {
        "pages/[id].edge": "@!component('components/outer')",
        "components/outer.edge": `outer ${seen}\n@!component('components/inner')`,
        "components/inner.edge": `inner ${seen}`,
      },
      async (app) => {
        const texts = await Promise.all(
          ["/1?q=a", "/2?q=b"].map(async (path) =>
            (await app.handle(new Request(`http://localhost${path}`))).text(),
          ),
        );
        expect(texts).toEqual([
          "outer 1 a /1inner 1 a /1",
          "outer 2 b /2inner 2 b /2",
        ]);
      },
    );
  });

  it("keeps the status of an abort() inside a component", async () => {
    await withViews(
      {
        "pages/item.edge": "@!component('components/missing')",
        "components/missing.edge": "{{ abort(404) }}",
      },
      async (app) => {
        const res = await app.handle(new Request("http://localhost/item"));
        expect(res.status).toBe(404);
      },
    );
  });

  it("reaches error templates", async () => {
    await withViews(
      {
        "pages/[id].edge": "{{ abort(403) }}",
        "errors/403.edge": `{{ statusCode }} ${seen}`,
        "errors/404.edge":
          "{{ statusCode }} {{ query.q }}\n@!component('components/path')",
        "components/path.edge": "{{ request.path }}",
      },
      async (app) => {
        const denied = await app.handle(new Request("http://localhost/7?q=a"));
        expect(await denied.text()).toBe("403 7 a /7");

        const missing = await app.handle(
          new Request("http://localhost/no/where?q=b"),
        );
        expect(await missing.text()).toBe("404 b/no/where");
      },
    );
  });
});
