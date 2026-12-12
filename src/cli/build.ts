import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { AdapterBuild } from "../core/db/contract";
import { buildAdminPlugins } from "./build-admin-plugins";
import { stageBuildAssets } from "./build-assets";

const root = process.cwd();
const outDir = join(root, "out");

console.log("Building for production...\n");

await stageBuildAssets(root, outDir);

// The database adapter says what the build needs from it (native bindings to copy, packages to
// keep out of the bundle, bundler patches) — this command doesn't know which database is in use.
// We resolve the project's own config here (same file loadConfig() reads from process.cwd() at
// runtime) to get at the adapter it configures.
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

// Each adapter says what it needs from the build, in the same shape.
let adapterBuilds: AdapterBuild[];
try {
  const { db, geo } = getConfig().adapters;
  const context = {
    target: "compile",
    outDir,
    log: console.log,
  } as const;
  adapterBuilds = [
    (await db.build?.(context)) ?? {},
    (await geo.build?.(context)) ?? {},
  ];
} catch (error) {
  console.error(
    `\n✗ ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}

// Generated build entry — a static, literal import of the project's config.ts so
// `bun build --compile` can trace and embed it (and the model files it dynamically
// imports) straight into the binary. loadConfig()'s normal dynamic-file-read path
// only works when running from source (`njin dev`/`njin start`), not from a
// standalone compiled executable with no source files alongside it.
//
// boot/banner are imported dynamically, AFTER loadConfig(config) — static imports are
// hoisted and evaluated before this file's own body runs, so a static `import { boot }`
// would pull in config/module.ts (and every module's init(), which read getConfig()) before
// loadConfig(config) below ever executes. Same reasoning as dev.ts/start.ts.
const entryPath = join(root, ".njin-build-entry.ts");
const configPath = join(root, "config.ts").replace(/\\/g, "/");

try {
  await Bun.write(
    entryPath,
    `import config from ${JSON.stringify(configPath)};
import { loadConfig } from "@njinlabs/njin/config";

await loadConfig(config);

const { boot } = await import("@njinlabs/njin/boot");
const { printBanner } = await import("@njinlabs/njin/banner");

await boot();
printBanner({ mode: "production" });
`,
  );

  const exeName = process.platform === "win32" ? "server.exe" : "server";

  const result = await Bun.build({
    entrypoints: [entryPath],
    compile: { outfile: join(outDir, exeName) },
    // Embedded in the binary; Bun remaps error.stack through it, so logs/Sentry show src/*.ts
    // paths instead of positions inside the bundle.
    sourcemap: "inline",
    // vite is dev-only (view.ts gates it behind `if (isDev)`, dead in production) — bundling
    // it would also drag in its own internal (not-installed) lazy `import("esbuild")`. The
    // adapters add whatever else they can't have bundled.
    external: ["vite", ...adapterBuilds.flatMap((b) => b.external ?? [])],
    plugins: adapterBuilds.flatMap((b) => b.plugins ?? []),
    // The CLI's `bun build --compile` implicitly inlines process.env.NODE_ENV as "production";
    // the Bun.build() JS API doesn't, so view.ts's top-level `isDev` check would otherwise read
    // undefined and take the dev branch (importing the externalized, not-on-disk `vite`).
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
  });

  if (!result.success) {
    console.error("\n✗ Build failed");
    for (const message of result.logs) console.error(message);
    process.exit(1);
  }

  console.log(`\n✓ Compiled server -> out/${exeName}`);
  for (const note of adapterBuilds.flatMap((b) => b.notes ?? [])) {
    console.log(note);
  }
  console.log(`\nRun it with:\n  cd out && ./${exeName}`);
} finally {
  await rm(entryPath, { force: true });
}
