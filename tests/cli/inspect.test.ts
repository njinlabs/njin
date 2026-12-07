import { expect, it } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../fixtures/projects/ok");
process.chdir(root);

const { inspect, formatInspection } = await import(
  "../../src/cli/project_inspect"
);

it("lists the models with their fields, the links between them, and the pages", async () => {
  const data = await inspect(root);

  expect(data.ok).toBe(true);
  const note = data.models.find((m) => m.prefix === "note");
  expect(note?.fields).toEqual([
    { name: "title", type: "string", required: true, renderAs: "text" },
    {
      name: "cover",
      type: "string",
      required: false,
      renderAs: "file",
      links: "file",
    },
  ]);
  expect(data.pages).toEqual([
    { route: "/", file: "src/views/pages/index.edge" },
  ]);

  const text = formatInspection(data);
  expect(text).toContain("note");
  expect(text).toContain("cover?: file -> file");
});
