import { expect, it } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../fixtures/projects/ok");
process.chdir(root);

const { check } = await import("../../src/cli/project_check");

it("passes a sound project, models with a file() field included, and boots it", async () => {
  const result = await check(root, { tsc: false, lint: false });

  expect(result.problems).toEqual([]);
  expect(result.ok).toBe(true);
  expect(result.ran).toContain("boot");
});
