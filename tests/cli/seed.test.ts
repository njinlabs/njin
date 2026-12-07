import { Database } from "bun:sqlite";
import { afterAll, expect, it } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../fixtures/projects/live");
const cli = resolve(import.meta.dir, "../../src/cli/index.ts");
const dbPath = join(tmpdir(), `njin-seed-${Bun.randomUUIDv7()}.db`);
afterAll(() => rmSync(dbPath, { force: true }));

const njin = async (...args: string[]) => {
  const proc = Bun.spawn(["bun", cli, ...args], {
    cwd: root,
    env: { ...process.env, NJIN_FIXTURE_DB: dbPath },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code: await proc.exited, out, err };
};

it("writes records into the project's own database, through the model", async () => {
  const { code, out } = await njin(
    "seed",
    "note",
    "--data",
    '[{"title":"One"},{"title":"Two"}]',
  );

  expect(code).toBe(0);
  expect(out).toContain("created 2 note");

  const db = new Database(dbPath, { readonly: true });
  const rows = db.query("select title from note order by title").all();
  db.close();
  expect(rows).toEqual([{ title: "One" }, { title: "Two" }]);
});

it("refuses a record the model would refuse, and a model that is not there", async () => {
  const invalid = await njin("seed", "note", "--data", "{}");
  expect(invalid.code).toBe(1);
  expect(invalid.err).toContain("note #1 is not valid");

  const unknown = await njin("seed", "nope", "--data", '{"title":"x"}');
  expect(unknown.code).toBe(1);
  expect(unknown.err).toContain('Unknown model "nope"');
});
