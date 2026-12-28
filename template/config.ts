import bunFilesystemAdapter from "@njinlabs/njin/adapters/bun_filesystem";
import { defineConfig } from "@njinlabs/njin/config";

export default defineConfig({
  port: Number(process.env.PORT ?? 3000),
  // The address visitors reach the site on, such as "https://example.com". Set it in production.
  publicUrl: process.env.PUBLIC_URL,
  img: {
    hosts: process.env.IMG_HOSTS
      ? process.env.IMG_HOSTS.split(",")
          .map((h) => h.trim())
          .filter(Boolean)
      : [],
  },
  adapters: {
    // The database is SQLite in data/app.db. For PostgreSQL or MySQL/MariaDB, import the adapter
    // from "@njinlabs/njin/adapters/postgres" (or ".../mysql") and pass it here:
    // db: postgresAdapter({ url: process.env.DATABASE_URL, tls: true }),
    file: bunFilesystemAdapter({ dir: "./uploads" }),
  },
  models: [
    // Register your models here, e.g.:
    // () => import("./src/models/post"),
  ],
  vars: [
    // Singleton settings objects (site name, SEO meta, ...), e.g.:
    // () => import("./src/vars/general"),
  ],
  helpers: [
    // Stateless functions exposed as Edge template globals, e.g.:
    // () => import("./src/helpers/format_date"),
  ],
  events: [
    // Listener files — imported here so their .listen() calls run at boot, e.g.:
    // () => import("./src/events/listeners/send_receipt"),
  ],
  // Logging goes to the console by default; add more destinations (any pino stream):
  // logger: { level: "info", streams: [{ stream: myStream, level: "error" }] },
  // Pages rendered on their first request and then cached until purgeStatic() (from "@njinlabs/njin/static");
  // dynamic routes like "/blog/:slug" work too, and { route: "/news", revalidate: 60 } refreshes in the background:
  // static: ["/", "/about"],
  routes: [
    // Custom Elysia routes, e.g.:
    // () => import("./src/routes/webhook"),
  ],
  plugins: [
    // Installable bundles of models/vars/hooks/events/routes, e.g.:
    // myPlugin({ apiKey: process.env.MY_PLUGIN_KEY! }),
  ],
});
