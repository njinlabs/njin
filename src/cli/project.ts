import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { NjinConfig } from "../core/runtime/config";
import { getConfig, loadConfig } from "../core/runtime/config";

// What the CLI commands that look at a project (`check`, `inspect`) share: load the project's
// config and everything it registers, and report what fails as data instead of throwing, so one
// broken file does not hide the others.

export type Problem = {
  kind: string;
  file?: string;
  line?: number;
  message: string;
};

type Factory = () => Promise<unknown>;

// A syntax error comes as Bun's own message object (not an Error), or several in an AggregateError.
export const describeError = (
  error: unknown,
): { message: string; file?: string; line?: number } => {
  const { message, errors, position, filename, line } = (error ?? {}) as {
    message?: string;
    errors?: unknown[];
    position?: { file: string; line: number } | null;
    filename?: string;
    line?: number;
  };
  if (errors?.length) return describeError(errors[0]);
  return {
    message: message ?? String(error),
    file: position?.file ?? filename,
    line: position?.line ?? line,
  };
};

// `() => import("./src/models/post")` says which file a factory stands for.
export const specifierOf = (factory: Factory): string | undefined =>
  /import\(\s*["'`]([^"'`]+)["'`]\s*\)/.exec(factory.toString())?.[1];

export const slash = (path: string) => path.replace(/\\/g, "/");

export const projectRel = (root: string, path: string) =>
  slash(relative(root, path)) || ".";

export const loadProjectConfig = async (
  root: string,
): Promise<{ config?: NjinConfig; problems: Problem[] }> => {
  const path = join(root, "config.ts");
  if (!existsSync(path)) {
    return {
      problems: [
        {
          kind: "config",
          file: "config.ts",
          message:
            "No config.ts at the project root. Run this from the project folder.",
        },
      ],
    };
  }

  try {
    const mod = await import(path);
    const config = (mod.default ?? {}) as NjinConfig;
    await loadConfig(config);
    return { config, problems: [] };
  } catch (error) {
    const { message, file, line } = describeError(error);
    return {
      problems: [{ kind: "config", file: file ?? "config.ts", line, message }],
    };
  }
};

export type Loaded<T> = { source?: string; value: T };

// Imports every factory of one kind. A failure is a problem against the file the factory names.
export const loadAll = async <T>(
  kind: string,
  factories: Factory[],
  root: string,
  problems: Problem[],
  pick: (mod: unknown) => T = (mod) => (mod as { default: T }).default,
): Promise<Loaded<T>[]> => {
  const loaded: Loaded<T>[] = [];
  for (const factory of factories) {
    const source = specifierOf(factory);
    try {
      loaded.push({ source, value: pick(await factory()) });
    } catch (error) {
      const { message, file, line } = describeError(error);
      problems.push({
        kind,
        file: file ? projectRel(root, file) : source,
        line,
        message,
      });
    }
  }
  return loaded;
};

export type Project = {
  root: string;
  problems: Problem[];
  config?: NjinConfig;
  models: Loaded<ModelLike>[];
  vars: Loaded<VarsLike>[];
  helpers: Loaded<{ name: string }>[];
  routes: Loaded<RouteLike>[];
  // The files hooks, events, routes and MCP tools were registered from.
  // Every file a factory of the kind names, loaded or not.
  sources: Record<"model" | "vars" | "helper", (string | undefined)[]>;
  registered: {
    hooks: string[];
    events: string[];
    routes: string[];
    mcpTools: string[];
  };
};

export type RouteLike = { routes?: { method: string; path: string }[] };

export type ModelLike = {
  name: string;
  prefix: string;
  validation: import("zod").ZodObject;
};
export type VarsLike = ModelLike;

export const loadProject = async (root: string): Promise<Project> => {
  const { config, problems } = await loadProjectConfig(root);
  const project: Project = {
    root,
    problems,
    config,
    models: [],
    vars: [],
    helpers: [],
    routes: [],
    sources: { model: [], vars: [], helper: [] },
    registered: { hooks: [], events: [], routes: [], mcpTools: [] },
  };
  if (!config) return project;

  const resolved = getConfig();
  // A model with a file() field needs the built-in file model to exist while it is defined.
  const { loadFileModel } = await import("../modules/file");
  await loadFileModel();
  project.sources = {
    model: resolved.models.map(specifierOf),
    vars: resolved.vars.map(specifierOf),
    helper: resolved.helpers.map(specifierOf),
  };
  project.models = await loadAll<ModelLike>(
    "model",
    resolved.models,
    root,
    problems,
  );
  project.vars = await loadAll<VarsLike>("vars", resolved.vars, root, problems);
  project.helpers = await loadAll<{ name: string }>(
    "helper",
    resolved.helpers,
    root,
    problems,
  );

  // Imported for their side effect (a hook or a listener registers itself) and to surface a
  // file that does not load.
  const named = (factories: Factory[]) =>
    factories.map((f) => specifierOf(f)).filter((s): s is string => !!s);
  await loadAll("hook", resolved.hooks, root, problems, () => null);
  await loadAll("event", resolved.events, root, problems, () => null);
  project.routes = await loadAll<RouteLike>(
    "route",
    resolved.routes,
    root,
    problems,
  );
  await loadAll("mcp tool", resolved.mcp.tools, root, problems, () => null);
  project.registered = {
    hooks: named(resolved.hooks),
    events: named(resolved.events),
    routes: named(resolved.routes),
    mcpTools: named(resolved.mcp.tools),
  };

  return project;
};

// The files under a folder that no factory of the kind points at: written, never registered.
export const unregistered = async (
  root: string,
  folder: string,
  sources: (string | undefined)[],
): Promise<string[]> => {
  const known = new Set(
    sources
      .filter((s): s is string => !!s && s.startsWith("."))
      .map((s) => slash(resolve(root, s)).replace(/\.(ts|js)$/, "")),
  );

  const found: string[] = [];
  const glob = new Bun.Glob("**/*.{ts,js}");
  const dir = join(root, folder);
  if (!existsSync(dir)) return found;

  for await (const file of glob.scan({ cwd: dir })) {
    if (/\.(test|spec)\.(ts|js)$/.test(file) || file.endsWith(".d.ts"))
      continue;
    const full = slash(join(dir, file)).replace(/\.(ts|js)$/, "");
    if (!known.has(full)) found.push(`${folder}/${slash(file)}`);
  }
  return found.sort();
};
