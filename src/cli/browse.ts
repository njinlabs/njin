import { join } from "node:path";
import { loadProjectConfig } from "./project";
import { parseArgs } from "./project_app";
import {
  findingsOf,
  formatReport,
  hasErrors,
  inspectPage,
  type PageReport,
  watchPage,
} from "./project_browse";
import { findBrowser, noBrowserHint, noWebViewHint } from "./project_browser";

// `njin browse </path>... [--url http://localhost:3000] [--width 390,1280] [--shot <dir>] [--json]`
// Opens the running site in a headless Chrome, Chromium or Edge already on this machine, driven by
// Bun.WebView, and reports what only a browser finds: script errors, failed requests, sideways
// scrolling, images that did not load, Alpine that did not start. `--shot <dir>` also saves a
// screenshot per page and width. Start the site first (`bun run dev`): styles and scripts come
// from the dev server.
const args = parseArgs(process.argv.slice(3));
const paths = args.positional.length ? args.positional : ["/"];
const root = process.cwd();

const fail = (message: string): never => {
  console.error(`✖ ${message}`);
  process.exit(2);
};

if (paths.some((p) => !p.startsWith("/"))) {
  fail("A path starts with /, e.g. njin browse /about");
}
if (typeof Bun.WebView !== "function") fail(noWebViewHint);

let base = args.get("url")?.replace(/\/$/, "");
if (!base) {
  const { getConfig } = await import("../core/runtime/config");
  const { config } = await loadProjectConfig(root);
  base = `http://localhost:${config ? getConfig().port : 3000}`;
}

try {
  await fetch(base, { signal: AbortSignal.timeout(4000) });
} catch {
  fail(
    `Nothing answers at ${base}. Start the site with \`bun run dev\` (keep it running) and try again, or pass --url.`,
  );
}

// Bun looks in the usual places itself; this adds Edge, and NJIN_BROWSER for an unusual install.
const executable = findBrowser();

const widths = (args.get("width") ?? "390,1280")
  .split(",")
  .map((w) => Number(w.trim()))
  .filter((w) => w > 0);
const shotDir = args.get("shot");
const origin = new URL(base).origin;

let consoleLog: { type: string; text: string }[] = [];
const view = new Bun.WebView({
  backend: { type: "chrome", path: executable, url: false },
  width: 1280,
  height: 900,
  console: (type: string, ...values: unknown[]) => {
    if (type === "error" || type === "warn") {
      consoleLog.push({
        type: type === "warn" ? "warning" : "error",
        text: values
          .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
          .join(" "),
      });
    }
  },
});

const reports: PageReport[] = [];
try {
  // The first navigation sets up the DevTools session; the script is then in every page after it.
  await view
    .navigate("about:blank")
    .catch((error: Error) => fail(`${noBrowserHint} (${error.message})`));
  await view.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: watchPage,
  });

  for (const path of paths) {
    for (const width of widths) {
      // A headless window is never narrower than about 500px, so the width is set by emulation.
      await view.cdp("Emulation.setDeviceMetricsOverride", {
        width,
        height: width < 600 ? 800 : 900,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
      consoleLog = [];

      let navigationError: string | undefined;
      try {
        await view.navigate(origin + path);
      } catch (error) {
        navigationError =
          error instanceof Error ? error.message : String(error);
      }

      // Alpine starts after the load event and images may still be coming: wait until the
      // number of resources has stopped changing.
      let last = -1;
      for (let i = 0; i < 20; i++) {
        const count = await view.evaluate<number>(
          'document.readyState === "complete" ? performance.getEntriesByType("resource").length : -2',
        );
        if (count === last && count >= 0) break;
        last = count;
        await new Promise((r) => setTimeout(r, 200));
      }

      const seen = await view.evaluate<{
        status: number;
        errors: string[];
        failed: { url: string; status: number }[];
      }>(`(() => ({
        status: performance.getEntriesByType("navigation")[0]?.responseStatus ?? 0,
        errors: window.__njin?.errors ?? [],
        failed: performance.getEntriesByType("resource")
          .filter((e) => e.responseStatus >= 400 || (e.responseStatus === 0 && e.name.startsWith(location.origin) && e.transferSize === 0 && e.decodedBodySize === 0))
          .map((e) => ({ url: e.name, status: e.responseStatus })),
      }))()`);

      const report: PageReport = {
        path,
        width,
        status: seen.status,
        title: await view.evaluate<string>("document.title"),
        console: consoleLog,
        pageErrors: [
          ...(navigationError ? [navigationError] : []),
          ...seen.errors,
        ],
        failedRequests: seen.failed.map((f) => ({
          url: f.url,
          status: f.status || null,
        })),
        dom: await view.evaluate<PageReport["dom"]>(inspectPage),
      };

      if (shotDir) {
        const name = `${path === "/" ? "index" : path.replace(/^\/|\/$/g, "").replace(/[^\w-]+/g, "_")}-${width}.png`;
        // The whole page, not only the first screen.
        const shot = (await view.cdp("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
        })) as { data: string };
        report.screenshot = join(shotDir, name);
        await Bun.write(report.screenshot, Buffer.from(shot.data, "base64"));
      }
      reports.push(report);
    }
  }
} finally {
  view.close();
  Bun.WebView.closeAll();
}

if (args.has("json")) {
  console.log(
    JSON.stringify(
      reports.map((r) => ({ ...r, findings: findingsOf(r) })),
      null,
      2,
    ),
  );
} else {
  for (const report of reports) console.log(formatReport(report));
}
process.exit(hasErrors(reports) ? 1 : 0);
