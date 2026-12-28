import { rm } from "node:fs/promises";
import { join } from "node:path";
import { buildAdminPlugins } from "./build-admin-plugins";
import { stageBuildAssets } from "./build-assets";

const root = process.cwd();
const outDir = join(root, "out");

console.log("Building worker for production...\n");

await stageBuildAssets(root, outDir);

const { loadConfig, getConfig } = await import("../core/runtime/config");
await loadConfig();

// The admin sides of the plugins, built against the admin's contract (or copied, when a package
// ships them built) and listed for GET /api/admin/manifest.
try {
  await buildAdminPlugins(getConfig().adminPlugins, outDir);
} catch (error) {
  console.error(
    `
✗ ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}
// Unlike `njin build`, this targets `bun out/worker.js` (or `new Worker("out/worker.js")`)
// running from inside the project tree (not a self-contained binary), so node_modules is
// always reachable via Bun's normal upward directory resolution.
const entryPath = join(root, ".njin-worker-entry.ts");
const configPath = join(root, "config.ts").replace(/\\/g, "/");

try {
  await Bun.write(
    entryPath,
    `import config from ${JSON.stringify(configPath)};
import { loadConfig } from "@njinlabs/njin/config";

// Both env vars must be set for real, and before the dynamic import() of boot below: static
// imports are hoisted and evaluated before this file's own body runs, so view.ts (reached
// transitively through that import) would otherwise still see NODE_ENV unset. Same reasoning
// as dev.ts/start.ts.
//
// NODE_ENV in particular is also baked in at build time via the "define" option below —
// @njinlabs/njin's own source (view.ts's dev/production check included) is bundled directly
// into worker.js (see the explicit "external" list below), not left as a separate runtime
// import, specifically because a Bun Worker thread does not reliably propagate an in-script
// process.env mutation across a module resolved from a genuinely external package — this
// runtime assignment is belt-and-suspenders for anything that still reads it at runtime
// (e.g. NJIN_WORKER, now read from the same bundled scope elysia.ts lives in).
process.env.NODE_ENV = "production";
process.env.NJIN_WORKER = "1";

// Defaults rootDir to wherever this bundle itself physically ends up at runtime — not
// process.cwd() (a supervisor process's Worker threads all share its cwd, so a runtime cwd
// fallback would resolve src/views, _admin, public, and upload dirs against the wrong
// directory), and not a literal build-time path baked in as a string constant either (that
// would keep pointing at this build's own source tree even after out/worker.js — and the
// public/src/views/_admin siblings staged alongside it — get copied somewhere else
// entirely, e.g. into a supervisor's per-client clients/<host>/ directory). import.meta.dir
// inside a Bun-bundled file resolves to that file's own real location at runtime, so it
// stays correct no matter where the bundle is moved.
await loadConfig({ ...config, rootDir: config.rootDir ?? import.meta.dir });

const { boot } = await import("@njinlabs/njin/boot");

// No printBanner() here — headless has no port/admin URL to show. serveWorker()'s own
// "ready" postMessage() (src/core/runtime/worker.ts) is the supervisor's readiness signal instead.
await boot();
`,
  );

  const result = await Bun.build({
    entrypoints: [entryPath],
    outdir: outDir,
    naming: "worker.js",
    target: "bun",
    // Inline (not linked/external) so the map travels with worker.js when it's copied into a
    // supervisor's clients/<host>/ directory. Bun remaps error.stack through it at runtime, so
    // logger/Sentry report src/*.ts paths and lines instead of worker.js:12:33.
    sourcemap: "inline",
    // @njinlabs/njin's own source bundles directly into worker.js (see the comment in the
    // generated entry above for why). Vite is dev only, and never reached with NODE_ENV baked in.
    external: ["vite"],
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
  });

  if (!result.success) {
    console.error("\n✗ Build failed");
    for (const message of result.logs) console.error(message);
    process.exit(1);
  }

  console.log("\n✓ Bundled worker -> out/worker.js");
  console.log('\nRun it as a Worker thread:\n  new Worker("./out/worker.js")');
} finally {
  await rm(entryPath, { force: true });
}
