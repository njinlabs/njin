import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultDbAdapter } from "../../../src/core/adapters/default_db";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "njin-default-db-"));
});

afterEach(async () => {
  // Windows keeps a closed database's files busy for a moment.
  await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(
    () => {},
  );
});

describe("defaultDbAdapter", () => {
  it("creates data/app.db, folder included", async () => {
    const adapter = defaultDbAdapter(root);
    await adapter.connect();
    await adapter.close();

    expect(existsSync(join(root, "data", "app.db"))).toBe(true);
  });

  it("refuses to start an empty database beside a SurrealDB one", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data", "CURRENT"), "");

    await expect(defaultDbAdapter(root).connect()).rejects.toThrow("SurrealDB");
    expect(existsSync(join(root, "data", "app.db"))).toBe(false);
  });
});
