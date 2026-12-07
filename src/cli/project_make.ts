import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

// `njin make:<kind> <name>`: writes a file the way the docs show it and, where the project has to
// be told about it, registers it in config.ts. Forgetting the registration is the usual mistake:
// the file is fine and nothing happens.

export const KINDS = [
  "model",
  "vars",
  "helper",
  "event",
  "route",
  "page",
  "layout",
  "component",
] as const;
export type Kind = (typeof KINDS)[number];

const words = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());

export const snake = (name: string) => words(name).join("_");
export const camel = (name: string) =>
  words(name)
    .map((w, i) => (i === 0 ? w : w[0]!.toUpperCase() + w.slice(1)))
    .join("");
export const title = (name: string) =>
  words(name)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");

export type MadeFile = { path: string; content: string };
export type Plan = {
  files: MadeFile[];
  // Which config.ts array the entry goes in, and the file it imports.
  register?: { key: string; specifier: string }[];
};

type Options = { draftable?: boolean; i18n?: boolean };

export const planFor = (
  kind: Kind,
  rawName: string,
  options: Options = {},
  root?: string,
): Plan => {
  const name = snake(rawName);
  if (kind !== "page" && !/^[a-z][a-z0-9_]*$/.test(name)) {
    throw new Error(
      `"${rawName}" is not a usable name: use letters, digits and "_" or "-", starting with a letter.`,
    );
  }

  switch (kind) {
    case "model": {
      const titleField = options.i18n
        ? 'text({ label: "Title", localized: true })'
        : 'text({ label: "Title" })';
      const flags = [
        options.draftable ? "  draftable: true,\n" : "",
        options.i18n ? "  i18n: true,\n" : "",
      ].join("");
      return {
        files: [
          {
            path: `src/models/${name}.ts`,
            content: `import { makeModel, text } from "@njinlabs/njin";
import z from "zod";

const ${camel(name)} = makeModel("${name}", {
  name: "${title(name)}",
  searchFields: ["title"],
${flags}  schema: z.object({
    title: ${titleField},
  }),
});

export default ${camel(name)};
`,
          },
        ],
        register: [{ key: "models", specifier: `./src/models/${name}` }],
      };
    }
    case "vars":
      return {
        files: [
          {
            path: `src/vars/${name}.ts`,
            content: `import { makeVars, text } from "@njinlabs/njin";
import z from "zod";

const ${camel(name)} = makeVars("${name}", {
  name: "${title(name)}",
  schema: z.object({
    // Every field needs a default: get() returns a complete object before anything is saved.
    title: text({ label: "Title" }, (z) => z.default("")),
  }),
});

export default ${camel(name)};
`,
          },
        ],
        register: [{ key: "vars", specifier: `./src/vars/${name}` }],
      };
    case "helper":
      return {
        files: [
          {
            path: `src/helpers/${name}.ts`,
            content: `import { defineHelper } from "@njinlabs/njin";

// Callable from any template as ${camel(name)}(...).
export default defineHelper("${camel(name)}", (value: string) => {
  return value;
});
`,
          },
        ],
        register: [{ key: "helpers", specifier: `./src/helpers/${name}` }],
      };
    case "event":
      return {
        files: [
          {
            path: `src/events/${name}.ts`,
            content: `import { makeEvent } from "@njinlabs/njin";

// Dispatch with ${camel(name)}.dispatch({ ... }) from anywhere.
const ${camel(name)} = makeEvent<{ id: string }>();

export default ${camel(name)};
`,
          },
          {
            path: `src/events/listeners/${name}.ts`,
            content: `import ${camel(name)} from "../${name}";

${camel(name)}.listen(async (payload) => {
  // An error here is logged and never reaches whoever dispatched.
});
`,
          },
        ],
        register: [
          { key: "events", specifier: `./src/events/listeners/${name}` },
        ],
      };
    case "route":
      return {
        files: [
          {
            path: `src/routes/${name}.ts`,
            content: `import { route } from "@njinlabs/njin";

// Add \`auth\` to a handler's options to protect it (see "Protecting your own routes").
export default route({ prefix: "/api/${name.replace(/_/g, "-")}" }).get("/", () => ({
  data: [],
}));
`,
          },
        ],
        register: [{ key: "routes", specifier: `./src/routes/${name}` }],
      };
    case "layout":
      return {
        files: [
          {
            path: `src/views/layouts/${name}.edge`,
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{{ await $slots.title?.() ?? 'Site' }}}</title>
  {{{ await vite.asset('src/client/main.ts') }}}
</head>
<body>
  {{{ await $slots.main() }}}
</body>
</html>
`,
          },
        ],
      };
    case "component":
      return {
        files: [
          {
            path: `src/views/components/${name}.edge`,
            content: `<div>
  {{{ await $slots.main() }}}
</div>
`,
          },
        ],
      };
    case "page": {
      // A page keeps its path: "blog/[slug]" is /blog/:slug, so only the segments are cleaned.
      const path = rawName
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "")
        .replace(/\.edge$/, "");
      if (
        !path ||
        path
          .split("/")
          .some((s) => !/^(\[[A-Za-z_]\w*\]|[a-z0-9][a-z0-9_-]*)$/.test(s))
      ) {
        throw new Error(
          `"${rawName}" is not a usable page path: use segments like "about", "blog/index" or "blog/[slug]".`,
        );
      }
      const layout =
        root && existsSync(join(root, "src/views/layouts/main.edge"));
      const body = `<h1>${title(path.split("/").at(-1)!.replace(/[[\]]/g, ""))}</h1>`;
      return {
        files: [
          {
            path: `src/views/pages/${path}.edge`,
            content: layout
              ? `@component('layouts/main')
  @slot('title')
    ${title(path.split("/").at(-1)!.replace(/[[\]]/g, ""))}
  @end

  @slot('main')
    ${body}
  @end
@end
`
              : `${body}\n`,
          },
        ],
      };
    }
  }
};

// The offsets of the array that `key` holds in config.ts's object, found with the project's own
// TypeScript rather than by pattern, so formatting and comments do not matter.
const insertion = async (root: string, source: string, key: string) => {
  const tsPath = Bun.resolveSync("typescript", root);
  const ts = (await import(tsPath)).default as typeof import("typescript");
  const file = ts.createSourceFile(
    "config.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
  );

  let object: import("typescript").ObjectLiteralExpression | undefined;
  const visit = (node: import("typescript").Node) => {
    if (object) return;
    if (ts.isExportAssignment(node)) {
      const e = node.expression;
      if (ts.isObjectLiteralExpression(e)) object = e;
      else if (
        ts.isCallExpression(e) &&
        ts.isObjectLiteralExpression(e.arguments[0]!)
      ) {
        object = e.arguments[0] as import("typescript").ObjectLiteralExpression;
      }
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (!object) {
    throw new Error(
      "Could not find the config object in config.ts (expected `export default defineConfig({ ... })`). Add the registration by hand.",
    );
  }

  const prop = object.properties.find(
    (p): p is import("typescript").PropertyAssignment =>
      ts.isPropertyAssignment(p) && p.name.getText(file) === key,
  );

  const indentOf = (node: import("typescript").Node) => {
    const start = node.getStart(file);
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    return source.slice(lineStart, start).match(/^\s*/)![0];
  };

  if (prop && ts.isArrayLiteralExpression(prop.initializer)) {
    const array = prop.initializer;
    const last = array.elements.at(-1);
    if (!last)
      return {
        at: array.getStart(file) + 1,
        before: "",
        after: "",
        array: true,
        empty: true,
      };
    const multiline = source
      .slice(array.getStart(file), last.getStart(file))
      .includes("\n");
    return {
      at: last.getEnd(),
      before: multiline ? `,\n${indentOf(last)}` : ", ",
      after: "",
      array: true,
      empty: false,
    };
  }
  if (prop) {
    throw new Error(
      `config.ts: "${key}" is not an array literal. Add the registration by hand.`,
    );
  }

  const lastProp = object.properties.at(-1);
  const inner = lastProp ? indentOf(lastProp) : `${indentOf(object)}  `;
  return {
    at: lastProp ? lastProp.getEnd() : object.getStart(file) + 1,
    before: lastProp ? `,\n${inner}` : `\n${inner}`,
    after: lastProp ? "" : `,\n${indentOf(object)}`,
    array: false,
    empty: false,
  };
};

export const registerInConfig = async (
  root: string,
  key: string,
  specifier: string,
): Promise<"added" | "present"> => {
  const path = join(root, "config.ts");
  if (!existsSync(path)) throw new Error("No config.ts at the project root.");

  const source = await Bun.file(path).text();
  if (source.includes(`"${specifier}"`) || source.includes(`'${specifier}'`)) {
    return "present";
  }

  const entry = `() => import("${specifier}")`;
  const spot = await insertion(root, source, key);
  const text = spot.array
    ? spot.empty
      ? entry
      : `${spot.before}${entry}`
    : `${spot.before}${key}: [${entry}]${spot.after}`;

  await Bun.write(
    path,
    source.slice(0, spot.at) + text + source.slice(spot.at),
  );
  return "added";
};

export const make = async (
  root: string,
  kind: Kind,
  name: string,
  options: Options = {},
) => {
  const plan = planFor(kind, name, options, root);

  for (const file of plan.files) {
    if (existsSync(join(root, file.path))) {
      throw new Error(`${file.path} already exists. Nothing was written.`);
    }
  }

  for (const file of plan.files) {
    await mkdir(dirname(join(root, file.path)), { recursive: true });
    await Bun.write(join(root, file.path), file.content);
  }

  const registered: string[] = [];
  for (const { key, specifier } of plan.register ?? []) {
    if ((await registerInConfig(root, key, specifier)) === "added") {
      registered.push(`${key}: ${specifier}`);
    }
  }

  return { files: plan.files.map((f) => f.path), registered };
};
