import { afterAll, expect, it } from "bun:test";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { camel, make, snake, title } from "../../src/cli/project_make";

// Inside the repo, so `typescript` resolves from the folder as it does in a project.
const base = join(import.meta.dir, ".tmp-make");
afterAll(() => rmSync(base, { recursive: true, force: true }));

const project = async (name: string, config: string) => {
  const root = join(base, name);
  mkdirSync(root, { recursive: true });
  await Bun.write(join(root, "config.ts"), config);
  return root;
};
const read = (root: string, path: string) => Bun.file(join(root, path)).text();

it("turns any spelling of a name into the forms a project uses", () => {
  expect(snake("BlogPost")).toBe("blog_post");
  expect(snake("blog-post")).toBe("blog_post");
  expect(camel("blog_post")).toBe("blogPost");
  expect(title("blog_post")).toBe("Blog Post");
});

it("adds a model to an existing multi-line list, keeping the style", async () => {
  const root = await project(
    "multi",
    `import { defineConfig } from "@njinlabs/njin/config";

export default defineConfig({
  port: 3000,
  models: [
    () => import("./src/models/a"),
  ],
});
`,
  );
  const result = await make(root, "model", "BlogPost", { draftable: true });

  expect(result.files).toEqual(["src/models/blog_post.ts"]);
  expect(await read(root, "config.ts")).toContain(
    `    () => import("./src/models/a"),\n    () => import("./src/models/blog_post"),\n  ],`,
  );
  const model = await read(root, "src/models/blog_post.ts");
  expect(model).toContain('makeModel("blog_post"');
  expect(model).toContain("draftable: true");
});

it("adds a one-line list, an empty list and a missing key", async () => {
  const root = await project(
    "shapes",
    `export default {
  models: [() => import("./src/models/a")],
  vars: [],
};
`,
  );
  await make(root, "model", "b");
  await make(root, "vars", "site");
  await make(root, "helper", "format_date");

  const config = await read(root, "config.ts");
  expect(config).toContain(
    `models: [() => import("./src/models/a"), () => import("./src/models/b")]`,
  );
  expect(config).toContain(`vars: [() => import("./src/vars/site")]`);
  expect(config).toContain(
    `helpers: [() => import("./src/helpers/format_date")]`,
  );
});

it("writes an event with its listener and registers the listener", async () => {
  const root = await project("event", `export default defineConfig({});\n`);
  const result = await make(root, "event", "order_paid");

  expect(result.files).toEqual([
    "src/events/order_paid.ts",
    "src/events/listeners/order_paid.ts",
  ]);
  expect(await read(root, "config.ts")).toContain(
    `events: [() => import("./src/events/listeners/order_paid")]`,
  );
});

it("makes a page under its route, using the main layout when there is one", async () => {
  const root = await project("pages", `export default {};\n`);
  await make(root, "page", "about");
  expect(await read(root, "src/views/pages/about.edge")).not.toContain(
    "@component",
  );

  await make(root, "layout", "main");
  await make(root, "page", "blog/[slug]");
  expect(await read(root, "src/views/pages/blog/[slug].edge")).toContain(
    "@component('layouts/main')",
  );
});

it("never overwrites, and refuses a name it cannot use", async () => {
  const root = await project("guard", `export default {};\n`);
  await make(root, "helper", "x");

  await expect(make(root, "helper", "x")).rejects.toThrow("already exists");
  await expect(make(root, "model", "1bad")).rejects.toThrow(
    "not a usable name",
  );
  await expect(make(root, "page", "Bad Page")).rejects.toThrow(
    "not a usable page path",
  );
});

it("does not register twice", async () => {
  const root = await project(
    "twice",
    `export default { models: [() => import("./src/models/a")] };\n`,
  );
  const { registerInConfig } = await import("../../src/cli/project_make");

  expect(await registerInConfig(root, "models", "./src/models/a")).toBe(
    "present",
  );
});
