// `njin browse`: what a real browser finds on a page that HTML alone does not show: scripts that
// throw, requests that fail, a layout that scrolls sideways, images that did not load, Alpine
// that never started. The browser part is thin and in browse.ts; what is made of what it reports
// is here.

export type Severity = "error" | "warning";
export type Finding = { severity: Severity; kind: string; message: string };

export type PageReport = {
  path: string;
  width: number;
  status: number;
  title: string;
  console: { type: string; text: string }[];
  pageErrors: string[];
  failedRequests: { url: string; status: number | null; reason?: string }[];
  dom: {
    lang: string;
    viewportMeta: boolean;
    h1Count: number;
    overflowX: {
      scrollWidth: number;
      innerWidth: number;
      widest?: string;
    } | null;
    brokenImages: string[];
    imagesWithoutAlt: string[];
    cloakedLeft: number;
    usesAlpine: boolean;
    alpineLoaded: boolean;
  };
  screenshot?: string;
};

export const findingsOf = (report: PageReport): Finding[] => {
  const out: Finding[] = [];
  const add = (severity: Severity, kind: string, message: string) =>
    out.push({ severity, kind, message });

  if (report.status >= 400 || report.status === 0) {
    add("error", "status", `the page answered ${report.status || "nothing"}`);
  }
  for (const m of report.console) {
    if (m.type === "error") add("error", "console", m.text);
    else if (m.type === "warning") add("warning", "console", m.text);
  }
  for (const e of report.pageErrors) add("error", "script", e);
  for (const r of report.failedRequests) {
    // Browsers ask for /favicon.ico on their own when the page names no icon.
    const severity = /\/favicon\.ico$/.test(r.url) ? "warning" : "error";
    add(
      severity,
      "request",
      `${r.status ?? "failed"} ${r.url}${r.reason ? ` (${r.reason})` : ""}`,
    );
  }

  const { dom } = report;
  if (dom.overflowX) {
    add(
      "error",
      "overflow",
      `scrolls sideways at ${dom.overflowX.innerWidth}px wide (content is ${dom.overflowX.scrollWidth}px)${dom.overflowX.widest ? `, widest: ${dom.overflowX.widest}` : ""}`,
    );
  }
  for (const src of dom.brokenImages)
    add("error", "image", `did not load: ${src}`);
  if (dom.usesAlpine && !dom.alpineLoaded) {
    add(
      "error",
      "alpine",
      "the page has x-data but Alpine did not start (is src/client/main.ts loaded?)",
    );
  } else if (dom.cloakedLeft > 0) {
    add(
      "error",
      "alpine",
      `${dom.cloakedLeft} element(s) still have x-cloak: Alpine failed to initialise them`,
    );
  }
  for (const src of dom.imagesWithoutAlt)
    add("warning", "alt", `image without alt: ${src}`);
  if (!report.title.trim()) add("warning", "seo", "empty <title>");
  if (dom.h1Count !== 1)
    add("warning", "seo", `${dom.h1Count} h1 elements (expected one)`);
  if (!dom.lang) add("warning", "seo", "no lang on <html>");
  if (!dom.viewportMeta) add("warning", "responsive", "no viewport meta tag");
  return out;
};

export const formatReport = (report: PageReport) => {
  const findings = findingsOf(report);
  const head = `${report.path} @${report.width}px  HTTP ${report.status}  "${report.title}"`;
  const lines = findings.map(
    (f) => `  ${f.severity === "error" ? "✖" : "!"} ${f.kind}: ${f.message}`,
  );
  if (report.screenshot) lines.push(`  screenshot: ${report.screenshot}`);
  return [findings.length ? head : `${head}  ✔`, ...lines].join("\n");
};

export const hasErrors = (reports: PageReport[]) =>
  reports.some((r) => findingsOf(r).some((f) => f.severity === "error"));

// Added to every page before its own scripts run: collects what the page throws.
export const watchPage = `window.__njin = { errors: [] };
addEventListener("error", (e) => { if (!(e.target instanceof Element)) window.__njin.errors.push(String(e.message)); });
addEventListener("unhandledrejection", (e) => window.__njin.errors.push("Unhandled rejection: " + String(e.reason)));`;

// The script that runs inside the page. A string, so that it is not compiled with this file's
// own globals.
export const inspectPage = `(() => {
  const short = (el) => {
    const id = el.id ? "#" + el.id : "";
    const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".") : "";
    return el.tagName.toLowerCase() + id + cls;
  };
  const iw = window.innerWidth;
  const sw = document.documentElement.scrollWidth;
  let widest;
  if (sw > iw + 1) {
    let max = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.right > max) { max = r.right; widest = short(el); }
    }
  }
  const imgs = [...document.images];
  return {
    lang: document.documentElement.lang || "",
    viewportMeta: !!document.querySelector('meta[name="viewport"]'),
    h1Count: document.querySelectorAll("h1").length,
    overflowX: sw > iw + 1 ? { scrollWidth: sw, innerWidth: iw, widest } : null,
    brokenImages: imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.getAttribute("src") || i.currentSrc),
    imagesWithoutAlt: imgs.filter((i) => !i.hasAttribute("alt")).map((i) => i.getAttribute("src") || ""),
    cloakedLeft: document.querySelectorAll("[x-cloak]").length,
    usesAlpine: !!document.querySelector("[x-data]"),
    alpineLoaded: !!window.Alpine,
  };
})()`;
