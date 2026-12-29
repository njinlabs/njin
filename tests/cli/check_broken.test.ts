import { expect, it } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../fixtures/projects/broken");
process.chdir(root);

const { check } = await import("../../src/cli/project_check");

it("names every file that is wrong, by kind", async () => {
  const { ok, problems } = await check(root, { tsc: false, lint: false });
  const has = (kind: string, text: string) =>
    problems.some(
      (p) => p.kind === kind && `${p.file ?? ""} ${p.message}`.includes(text),
    );

  expect(ok).toBe(false);
  expect(has("model", "ghost failed to load")).toBe(true);
  expect(has("model", 'post.topic points at "orphan"')).toBe(true);
  expect(has("unregistered", "src/models/orphan.ts")).toBe(true);
  // ghost is registered, it just does not load: not a file that was forgotten.
  expect(has("unregistered", "src/models/ghost.ts")).toBe(false);
  expect(
    problems.some(
      (p) => p.kind === "template" && p.file === "src/views/pages/index.edge",
    ),
  ).toBe(true);
  expect(has("helper", '"query" is already a template global')).toBe(true);
  // A boot would only stop at the first of these, so it does not run on top of them.
  expect(problems.some((p) => p.kind === "boot")).toBe(false);
});
