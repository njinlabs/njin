import { existsSync } from "node:fs";
import { join } from "node:path";
import { sqlAdapter } from "./sql/adapter";
import { sqliteDialect } from "./sql/dialects/sqlite";
import { sqliteClient } from "./sql/sqlite_client";

// The database a project gets when its config names none: SQLite in <rootDir>/data/app.db.
export const defaultDbAdapter = (rootDir: string) => {
  const dir = join(rootDir, "data");
  const path = join(dir, "app.db");

  return sqlAdapter({
    name: "sqlite",
    dialect: sqliteDialect,
    connect: () => {
      // SurrealDB was the default before 2.0. Starting an empty database beside its files would look
      // like lost content, and would open the admin's first-user setup to anyone.
      // CURRENT is a file RocksDB always keeps.
      if (!existsSync(path) && existsSync(join(dir, "CURRENT"))) {
        throw new Error(
          `${dir} holds a SurrealDB database, which njin no longer supports. Stay on njin 1.x to ` +
            "keep using it, or move that folder away to start over on SQLite.",
        );
      }
      return sqliteClient(path);
    },
    describe: () => path,
  });
};
