import { afterAll, describe, expect, it, mock } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as realConfig from "../../src/core/runtime/config";
import * as realAnalyticsModule from "../../src/modules/analytics";
import * as realElysiaModule from "../../src/modules/elysia";
import * as realLoggerModule from "../../src/modules/logger";
import { makeFakeElysia } from "../helpers/fake_elysia";

// Production-mode page routes. NODE_ENV is read once at view.ts load time, so it is set
// before the dynamic import (and this file needs its own module registry).
process.env.NODE_ENV = "production";

const dir = mkdtempSync(join(tmpdir(), "njin-view-prodpages-"));
const views = join(dir, "src", "views");
mkdirSync(join(views, "pages"), { recursive: true });
mkdirSync(join(views, "errors"), { recursive: true });
mkdirSync(join(views, "pages", "blog"), { recursive: true });
mkdirSync(join(dir, "public", "blog"), { recursive: true });
mkdirSync(join(dir, "public", "assets"), { recursive: true });
writeFileSync(join(views, "pages", "ok.edge"), "<h1>ok</h1>");
writeFileSync(join(views, "pages", "boom.edge"), "{{ missing.deep.value }}");
writeFileSync(join(views, "errors", "500.edge"), "<h1>Custom 500</h1>");
writeFileSync(join(dir, "public", "robots.txt"), "User-agent: *");
writeFileSync(join(dir, "public", "assets", "app.js"), "console.log(1)");

writeFileSync(join(views, "pages", "[slug].edge"), "page {{ params.slug }}");
writeFileSync(
  join(views, "pages", "blog", "[slug].edge"),
  "post {{ params.slug }}",
);
writeFileSync(join(dir, "public", "blog", "cover.txt"), "cover");

writeFileSync(join(dir, "public", "foto saya.txt"), "foto");
writeFileSync(join(dir, "secret.txt"), "secret");

const errorLog: unknown[] = [];

mock.module("../../src/core/runtime/config", () => ({
  ...realConfig,
  getConfig: () => ({ models: [], vars: [], helpers: [], rootDir: dir }),
}));
mock.module("../../src/modules/analytics", () => ({
  ...realAnalyticsModule,
  default: () => ({ track: async () => {} }),
  resolveClientIp: () => null,
}));
mock.module("../../src/modules/logger", () => ({
  ...realLoggerModule,
  default: () => ({ error: (e: unknown) => errorLog.push(e) }),
}));

const fakeElysia = makeFakeElysia();
mock.module("../../src/modules/elysia", () => ({
  ...realElysiaModule,
  default: fakeElysia.fn,
}));

const { default: view } = await import("../../src/modules/view");
await view.init();
const app = fakeElysia.buildApp();

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("production page routes", () => {
  it("renders errors/500.edge (not JSON) when a page crashes, hides details, and logs the error", async () => {
    const res = await app.handle(new Request("http://localhost/boom"));

    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("<h1>Custom 500</h1>");
    expect(errorLog).toHaveLength(1);
  });

  it("sends HSTS only over https", async () => {
    const plain = await app.handle(new Request("http://localhost/ok"));
    expect(plain.headers.get("strict-transport-security")).toBeNull();

    const viaProxy = await app.handle(
      new Request("http://localhost/ok", {
        headers: { "x-forwarded-proto": "https" },
      }),
    );
    expect(viaProxy.headers.get("strict-transport-security")).toContain(
      "max-age=",
    );
  });

  it("serves built assets and public files, and 404s the rest with headers", async () => {
    const asset = await app.handle(
      new Request("http://localhost/assets/app.js"),
    );
    expect(asset.status).toBe(200);
    expect(await asset.text()).toBe("console.log(1)");

    const missingAsset = await app.handle(
      new Request("http://localhost/assets/none.js"),
    );
    expect(missingAsset.status).toBe(404);

    const robots = await app.handle(new Request("http://localhost/robots.txt"));
    expect(await robots.text()).toBe("User-agent: *");

    const nope = await app.handle(new Request("http://localhost/no/such"));
    expect(nope.status).toBe(404);
    expect(nope.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("serves a public file rather than the dynamic page that matches its path", async () => {
    const get = async (path: string) =>
      (await app.handle(new Request(`http://localhost${path}`))).text();

    expect(await get("/robots.txt")).toBe("User-agent: *");
    expect(await get("/blog/cover.txt")).toBe("cover");
    expect(await get("/hello")).toBe("page hello");
    expect(await get("/blog/hello")).toBe("post hello");
  });

  it("finds a public file whose name is percent-encoded in the URL", async () => {
    const res = await app.handle(
      new Request("http://localhost/foto%20saya.txt"),
    );
    expect(await res.text()).toBe("foto");
  });

  it("never reads outside public/, and takes a broken encoding as no file", async () => {
    for (const path of ["/..%2fsecret.txt", "/%2e%2e%5csecret.txt"]) {
      const res = await app.handle(new Request(`http://localhost${path}`));
      expect(await res.text()).not.toBe("secret");
    }
    for (const path of ["/no/%E0%A4%A", "/no/a%00b"]) {
      const res = await app.handle(new Request(`http://localhost${path}`));
      expect([path, res.status]).toEqual([path, 404]);
    }
  });
});
