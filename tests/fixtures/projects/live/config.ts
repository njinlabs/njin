import sqliteAdapter from "../../../../src/core/adapters/sqlite";
import { defineConfig } from "../../../../src/core/runtime/config";

// A project with a database of its own, for what `--live` and `njin seed` write to.
export default defineConfig({
  rootDir: import.meta.dir,
  adapters: {
    db: sqliteAdapter({ path: process.env.NJIN_FIXTURE_DB ?? ":memory:" }),
  },
  models: [() => import("./src/models/note")],
});
