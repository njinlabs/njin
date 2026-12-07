import { resolve } from "node:path";
import z from "zod";
import { loadProject, type ModelLike } from "./project";

// What `njin render`, `njin request` and `njin seed` share: the project's own app, booted
// in-process (no port) and called directly. By default on a throwaway in-memory SQLite, so a
// request cannot change the project's data; `live` runs on the database the project is
// configured with.

export const parseArgs = (argv: string[]) => {
  const positional: string[] = [];
  const flags = new Map<string, string[]>();
  const SWITCHES = new Set(["live", "html", "summary", "json"]);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const name = arg.slice(2);
    const value = SWITCHES.has(name) ? "true" : (argv[++i] ?? "");
    flags.set(name, [...(flags.get(name) ?? []), value]);
  }

  return {
    positional,
    has: (name: string) => flags.has(name),
    get: (name: string) => flags.get(name)?.at(-1),
    all: (name: string) => flags.get(name) ?? [],
  };
};

export type SeedData = Record<string, Record<string, unknown>[]>;

export const bootProjectApp = async (root: string, live: boolean) => {
  const project = await loadProject(root);
  if (!project.config) {
    throw new Error(
      project.problems[0]?.message ?? "The project's config.ts did not load.",
    );
  }

  const { getConfig } = await import("../core/runtime/config");
  const { createTestApp } = await import("../core/api/testing");
  const adapters = live
    ? { ...project.config.adapters, db: getConfig().adapters.db }
    : project.config.adapters;
  const app = await createTestApp({ ...project.config, adapters });

  const models = new Map(project.models.map((m) => [m.value.prefix, m.value]));

  // Creates records the way the API does: parsed by the model's schema first (model.create() does
  // not validate), then through create(), so hooks and unique checks run too.
  const seed = async (data: SeedData) => {
    const made: Record<string, number> = {};
    for (const [prefix, rows] of Object.entries(data)) {
      const model = models.get(prefix) as
        | (ModelLike & { create(row: never): Promise<unknown> })
        | undefined;
      if (!model) {
        throw new Error(
          `Unknown model "${prefix}". Registered: ${[...models.keys()].join(", ") || "(none)"}`,
        );
      }
      for (const [index, row] of rows.entries()) {
        const parsed = model.validation.safeParse(row);
        if (!parsed.success) {
          throw new Error(
            `${prefix} #${index + 1} is not valid:
${z.prettifyError(parsed.error)}`,
          );
        }
        await model.create(parsed.data as never);
      }
      made[prefix] = rows.length;
    }
    return made;
  };

  return { app, seed, models };
};

export const readSeedFile = async (root: string, path: string) =>
  (await Bun.file(resolve(root, path)).json()) as SeedData;

// For the commands that only make sense with a project that boots: say why it does not.
export const bootOrExit = async (root: string, live: boolean) => {
  try {
    return await bootProjectApp(root, live);
  } catch (error) {
    console.error(
      `✖ ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(2);
  }
};
