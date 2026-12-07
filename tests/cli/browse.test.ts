import { afterAll, describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import {
  findingsOf,
  hasErrors,
  type PageReport,
} from "../../src/cli/project_browse";
import { findBrowser } from "../../src/cli/project_browser";

const clean = (): PageReport => ({
  path: "/",
  width: 390,
  status: 200,
  title: "Home",
  console: [],
  pageErrors: [],
  failedRequests: [],
  dom: {
    lang: "en",
    viewportMeta: true,
    h1Count: 1,
    overflowX: null,
    brokenImages: [],
    imagesWithoutAlt: [],
    cloakedLeft: 0,
    usesAlpine: false,
    alpineLoaded: false,
  },
});

describe("what a browser report means", () => {
  it("passes a clean page", () => {
    expect(findingsOf(clean())).toEqual([]);
    expect(hasErrors([clean()])).toBe(false);
  });

  it("separates what breaks a page from what is only worth fixing", () => {
    const report = clean();
    report.status = 500;
    report.console.push({ type: "error", text: "boom" });
    report.dom.overflowX = {
      scrollWidth: 900,
      innerWidth: 390,
      widest: "div.wide",
    };
    report.dom.usesAlpine = true;
    report.dom.imagesWithoutAlt = ["/a.png"];
    report.dom.h1Count = 2;
    report.failedRequests.push({ url: "http://x/favicon.ico", status: 404 });

    const found = findingsOf(report);
    const kinds = (severity: string) =>
      found
        .filter((f) => f.severity === severity)
        .map((f) => f.kind)
        .sort();

    expect(kinds("error")).toEqual(["alpine", "console", "overflow", "status"]);
    expect(kinds("warning")).toEqual(["alt", "request", "seo"]);
    expect(hasErrors([report])).toBe(true);
  });
});

it("looks only where it is told when a browser path is given", () => {
  const before = process.env.NJIN_BROWSER;
  process.env.NJIN_BROWSER = "/no/such/browser";
  expect(findBrowser()).toBeUndefined();
  process.env.NJIN_BROWSER = before;
  if (before === undefined) delete process.env.NJIN_BROWSER;
});

// Needs a Chrome, Chromium or Edge on the machine; CI runners have one, others skip.
describe.skipIf(!findBrowser())("in a real browser", () => {
  const html = `<!doctype html><html><head><title>Broken</title></head><body>
    <h1>Broken</h1>
    <div x-data x-cloak>never started</div>
    <div style="width:2000px;height:10px"></div>
    <img src="/missing.png" alt="missing">
    <script>throw new Error("boom from the page");</script>
  </body></html>`;

  const server = Bun.serve({
    port: 0,
    fetch: (req) =>
      new URL(req.url).pathname === "/"
        ? new Response(html, { headers: { "content-type": "text/html" } })
        : new Response("nope", { status: 404 }),
  });
  afterAll(() => server.stop(true));

  it("reports a script error, a sideways scroll, a missing image and an Alpine that never started", async () => {
    const proc = Bun.spawn(
      [
        "bun",
        resolve(import.meta.dir, "../../src/cli/index.ts"),
        "browse",
        "/",
        "--url",
        `http://localhost:${server.port}`,
        "--width",
        "390",
        "--json",
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    const [report] = JSON.parse(out) as (PageReport & {
      findings: { severity: string; kind: string }[];
    })[];
    const kinds = report!.findings
      .filter((f) => f.severity === "error")
      .map((f) => f.kind);

    expect(code).toBe(1);
    expect(report!.status).toBe(200);
    expect(report!.title).toBe("Broken");
    expect(kinds).toEqual(
      expect.arrayContaining(["script", "overflow", "request", "alpine"]),
    );
  }, 60000);
});
