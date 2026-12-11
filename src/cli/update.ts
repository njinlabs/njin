#!/usr/bin/env bun
import { existsSync } from "node:fs";
import { join } from "node:path";
import { syncAdmin } from "./sync";

const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
};

const root = process.cwd();
const pkgPath = join(root, "package.json");

// `--beta` is shorthand for `--tag beta`. Without either, only the stable channel (`latest`)
// is followed — a prerelease is published under its own dist-tag and never becomes `latest`.
const args = process.argv.slice(3);
const tagIndex = args.indexOf("--tag");
const requestedTag = args.includes("--beta")
  ? "beta"
  : tagIndex !== -1
    ? args[tagIndex + 1]
    : undefined;

if (tagIndex !== -1 && (!requestedTag || requestedTag.startsWith("-"))) {
  console.error(`✖ --tag needs a dist-tag name, e.g. "--tag beta".`);
  process.exit(1);
}

const distTag = requestedTag ?? "latest";

// `--admin` refreshes only the admin panel and leaves the njin dependency alone, so it needs no
// njin project: a folder that only runs njin (a plugin's `dev/`) can have a panel too. The
// channel is the one the folder's package.json pins njin to, or else the one of this CLI.
if (args.includes("--admin")) {
  const local = existsSync(pkgPath) ? await Bun.file(pkgPath).json() : {};
  const pinned =
    local.dependencies?.["@njinlabs/njin"] ??
    local.devDependencies?.["@njinlabs/njin"];
  const own = (
    await Bun.file(join(import.meta.dir, "../../package.json")).json()
  ).version as string;
  const beta = requestedTag
    ? requestedTag !== "latest"
    : String(pinned ?? own).includes("-");

  process.exit((await syncAdmin(root, beta)) ? 0 : 1);
}

if (!existsSync(pkgPath)) {
  console.error(
    `✖ No package.json found in ${root} — run this from an njin project root.`,
  );
  process.exit(1);
}

const pkg = await Bun.file(pkgPath).json();
const depKey = pkg.dependencies?.["@njinlabs/njin"]
  ? "dependencies"
  : pkg.devDependencies?.["@njinlabs/njin"]
    ? "devDependencies"
    : undefined;

if (!depKey) {
  console.error(
    `✖ "@njinlabs/njin" is not listed in this project's package.json — run this from an njin project root.`,
  );
  process.exit(1);
}

const currentPinned = String(pkg[depKey]["@njinlabs/njin"]).replace(
  /^[\^~]/,
  "",
);

// The admin panel follows the same channel as njin: a prerelease channel (or a project already
// pinned to a prerelease) takes prerelease panels too.
const adminBeta = requestedTag
  ? requestedTag !== "latest"
  : currentPinned.includes("-");

// The rest of an update, run by the njin that is installed now: the CLI running this one may be
// older. An njin from before sync.ts only gets its admin panel.
const sync = async () => {
  const script = join(root, "node_modules/@njinlabs/njin/src/cli/sync.ts");
  if (!existsSync(script)) return syncAdmin(root, adminBeta);
  const run = Bun.spawn(
    [process.execPath, script, ...(adminBeta ? ["--beta"] : [])],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  return (await run.exited) === 0;
};

console.log(
  `Checking ${distTag === "latest" ? "latest" : `"${distTag}"`} njin version...\n`,
);

const registryRes = await fetch(
  `https://registry.npmjs.org/@njinlabs/njin/${encodeURIComponent(distTag)}`,
);
if (!registryRes.ok) {
  console.error(
    registryRes.status === 404
      ? `✖ There is no "${distTag}" release of njin on npm.`
      : `✖ Could not reach the npm registry (HTTP ${registryRes.status}).`,
  );
  process.exit(1);
}

const { version: latest } = (await registryRes.json()) as { version: string };

// A project already on a prerelease would otherwise be moved *back* to the older stable
// version by a plain `njin update` — only an explicit --beta/--tag may change channel.
const isBehindCurrent = (() => {
  try {
    return Bun.semver.order(latest, currentPinned) === -1;
  } catch {
    return false;
  }
})();

if (!requestedTag && isBehindCurrent) {
  console.log(
    `${c.green}✓${c.reset} This project is on ${currentPinned}, ahead of the latest stable (${latest}) — nothing to update. Use "--beta" to follow the beta channel.
`,
  );
  await sync();
  process.exit(0);
}

if (currentPinned === latest) {
  console.log(
    `${c.green}✓${c.reset} Already on the latest version (${latest}) — nothing to update.
`,
  );
  await sync();
  process.exit(0);
}

console.log(`Updating njin ${currentPinned} -> ${latest}...\n`);

// A prerelease is pinned exactly: "^0.11.0-beta.1" would also accept later stable 0.x releases
// on the next install, silently leaving the beta channel the user chose.
pkg[depKey]["@njinlabs/njin"] = distTag === "latest" ? `^${latest}` : latest;
await Bun.write(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

console.log("Installing dependencies...\n");

const install = Bun.spawn(["bun", "install"], {
  cwd: root,
  stdout: "inherit",
  stderr: "inherit",
});
const installExitCode = await install.exited;

if (installExitCode !== 0) {
  console.error(`\n✖ "bun install" failed (exit code ${installExitCode}).`);
  console.error(
    `  package.json now points at njin ${latest}; run "bun install" manually to retry.`,
  );
  process.exit(installExitCode);
}

console.log("\nSyncing the admin panel and agent guides...\n");
const synced = await sync();

console.log(`
  ${c.bold}${c.cyan}njin update${c.reset} ${c.dim}done${c.reset}

  ${c.green}➜${c.reset}  njin ${currentPinned} -> ${latest}${
    synced
      ? ""
      : `
  ${c.dim}not everything was synced — run "bunx njin update" again${c.reset}`
  }
`);
