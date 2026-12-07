# Configuration (`config.ts`, project root)

There's no `.env` schema owned by njin anymore — `config.ts` is the single source of truth, and reading from `process.env` inside it is your own choice:

```ts
// config.ts
import { defineConfig } from "@njinlabs/njin/config";
import bunFilesystemAdapter from "@njinlabs/njin/adapters/bun_filesystem";

export default defineConfig({
  port: Number(process.env.PORT ?? 3000),
  db: {
    path: process.env.DB_PATH ?? "rocksdb://data",
    namespace: process.env.DB_NAMESPACE ?? "general",
    database: process.env.DB_DATABASE ?? "general",
    // Only needed for a remote db.path (ws://, wss://, http://, https://) — root/system
    // auth or a bearer token; embedded engines (rocksdb/mem/surrealkv) never need this.
    auth: process.env.DB_TOKEN
      ? process.env.DB_TOKEN
      : process.env.DB_USERNAME && process.env.DB_PASSWORD
        ? { username: process.env.DB_USERNAME, password: process.env.DB_PASSWORD }
        : undefined,
  },
  img: {
    hosts: ["example.com", "cdn.mysite.com"],
  },
  adapters: {
    file: bunFilesystemAdapter({ dir: "./uploads" }), // default if `adapters.file` is omitted entirely
  },
  models: [() => import("./src/models/post")],
  vars: [() => import("./src/vars/general")],
  helpers: [() => import("./src/helpers/format_date")],
  events: [() => import("./src/events/listeners/send_receipt")],
  routes: [() => import("./src/routes/webhook")],
  plugins: [], // see "Plugins" above
});
```

For S3 (or R2/Spaces/MinIO), use `s3Adapter` from `"@njinlabs/njin/adapters/s3"` instead — it requires `bucket` and accepts `region`, `accessKeyId`, `secretAccessKey`, `endpoint`, `publicUrl`.
