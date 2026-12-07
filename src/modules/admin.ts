import { join } from "node:path";
import Elysia from "elysia";
import { adminManifest } from "../core/http/admin_dev";
import { requestHostname } from "../core/http/dev_origin";
import { resolveSafePath } from "../core/http/path_guard";
import { makeModule } from "../core/module";
import { getConfig } from "../core/runtime/config";
import elysia from "./elysia";

// Lazy, not a top-level const — this file's static import runs before module.ts's own
// `await loadConfig()`, so getConfig() isn't populated yet at that point.
const adminDir = () => join(getConfig().rootDir, "_admin");
const indexFile = () => Bun.file(join(adminDir(), "index.html"));

const admin = makeModule(() => {
  const fn = () => {};

  fn.init = () => {
    const controller = new Elysia()
      // The admin asks which plugins to load; open to anyone, it only names files.
      .get("/api/admin/manifest", ({ request }) =>
        adminManifest(
          getConfig().adminPlugins,
          getConfig().rootDir,
          requestHostname(request),
        ),
      )
      .get("/_admin", () => indexFile())
      .get("/_admin/*", async ({ params }) => {
        // Elysia leaves wildcard params percent-encoded — decode before touching the filesystem.
        let decoded: string;
        try {
          decoded = decodeURIComponent(params["*"]);
        } catch {
          return indexFile();
        }

        const requested = resolveSafePath(adminDir(), decoded);
        if (!requested) return indexFile();

        const file = Bun.file(requested);
        if (await file.exists()) return file;

        // SPA fallback — let the admin panel's client-side router handle unknown paths.
        return indexFile();
      });

    elysia().use(controller);

    return {};
  };

  return fn;
});

export default admin;
