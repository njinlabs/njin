import { existsSync } from "node:fs";
import { join } from "node:path";

// Where a Chrome, Chromium or Edge already on the machine is. `njin browse` drives it with
// Bun.WebView: nothing to install, nothing downloaded.

const WINDOWS = [
  ["PROGRAMFILES", "Google/Chrome/Application/chrome.exe"],
  ["PROGRAMFILES(X86)", "Google/Chrome/Application/chrome.exe"],
  ["LOCALAPPDATA", "Google/Chrome/Application/chrome.exe"],
  ["PROGRAMFILES(X86)", "Microsoft/Edge/Application/msedge.exe"],
  ["PROGRAMFILES", "Microsoft/Edge/Application/msedge.exe"],
] as const;

const MAC = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

const LINUX = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
  "microsoft-edge",
];

// NJIN_BROWSER (or CHROME_PATH, or Bun's own BUN_CHROME_PATH) wins, so a machine with an unusual
// install can say where it is.
export const findBrowser = (): string | undefined => {
  const given =
    process.env.NJIN_BROWSER ??
    process.env.CHROME_PATH ??
    process.env.BUN_CHROME_PATH;
  if (given) return existsSync(given) ? given : undefined;

  if (process.platform === "win32") {
    for (const [env, rest] of WINDOWS) {
      const base = process.env[env];
      if (base && existsSync(join(base, rest))) return join(base, rest);
    }
    return undefined;
  }
  if (process.platform === "darwin") return MAC.find((p) => existsSync(p));
  for (const name of LINUX) {
    const found = Bun.which(name);
    if (found) return found;
  }
  return undefined;
};

export const noBrowserHint =
  "No Chrome, Chromium or Edge found. Install one, or set NJIN_BROWSER to the path of its executable.";

export const noWebViewHint =
  "njin browse needs Bun.WebView, which this Bun does not have. Run `bun upgrade`.";
