import { existsSync } from "node:fs";
import { join } from "node:path";
import { Edge } from "edge.js";
import type { z } from "zod";
import type { NjinConfig } from "../core/runtime/config";
import {
  describeError,
  loadProject,
  type Problem,
  projectRel,
  slash,
  unregistered,
} from "./project";

// `njin check`: everything that can be known about a project without a request: that the config
// and every file it registers load, that the models agree with each other, that every template
// compiles, then the project's own tsc and biome. Output is one line per problem
// (`kind file:line message`), or `--json`, so an agent can read it and fix by file.

const BUILT_IN_TARGETS = new Set(["user", "file", "access_group"]);

// What a template is given besides the project's own names: njin's, then EdgeJS's.
const TEMPLATE_GLOBALS = [
  "params",
  "query",
  "request",
  "abort",
  "vite",
  "imgOptimize",
];

// Models, vars groups and helpers are all template globals, in one namespace: a name used twice
// silently hides one of the two.
const globalNameProblems = (
  names: { kind: string; name: string }[],
): Problem[] => {
  const taken = new Set([
    ...TEMPLATE_GLOBALS,
    ...Object.keys(new Edge().globals),
  ]);
  const owners = new Map<string, string>();
  const problems: Problem[] = [];
  for (const { kind, name } of names) {
    const owner = owners.get(name);
    if (taken.has(name)) {
      problems.push({
        kind,
        message: `"${name}" is already a template global. Rename the ${kind}.`,
      });
    } else if (owner && owner !== kind) {
      // The same kind twice is reported as registered twice.
      problems.push({
        kind,
        message: `"${name}" is both a ${owner} and a ${kind}.`,
      });
    }
    owners.set(name, kind);
  }
  return problems;
};

const modelProblems = (
  models: { prefix: string; validation: z.ZodObject }[],
  kind: string,
  allowed: Set<string>,
): Problem[] => {
  const problems: Problem[] = [];
  for (const { prefix, validation } of models) {
    for (const [name, field] of Object.entries(validation.shape)) {
      const meta = (field as z.ZodType).meta() as
        | { renderAs?: string; model?: string }
        | undefined;
      const link = [
        "relation",
        "multi_relation",
        "file",
        "multi_file",
      ].includes(meta?.renderAs ?? "");
      if (link && meta?.model && !allowed.has(meta.model)) {
        problems.push({
          kind,
          message: `${prefix}.${name} points at "${meta.model}", which is not a registered model. Register it in config.ts or fix the name.`,
        });
      }
    }
  }
  return problems;
};

const duplicates = (kind: string, prefixes: string[]): Problem[] =>
  prefixes
    .filter((p, i) => prefixes.indexOf(p) !== i)
    .map((p) => ({ kind, message: `"${p}" is registered twice.` }));

const compileTemplates = async (root: string): Promise<Problem[]> => {
  const views = join(root, "src/views");
  if (!existsSync(views)) return [];

  const edge = new Edge();
  edge.mount(views);

  const problems: Problem[] = [];
  const glob = new Bun.Glob("**/*.edge");
  for await (const file of glob.scan({ cwd: views })) {
    const name = slash(file).replace(/\.edge$/, "");
    try {
      edge.asyncCompiler.compile(name);
    } catch (error) {
      const { message, line } = describeError(error);
      problems.push({
        kind: "template",
        file: `src/views/${slash(file)}`,
        line,
        message: message.split("\n")[0] ?? message,
      });
    }
  }
  return problems;
};

// Boots the whole app on a throwaway in-memory SQLite database (the project's own data is not
// touched): schema sync, hooks, routes, plugins and pages all have to come up.
const bootProblems = async (config: NjinConfig): Promise<Problem[]> => {
  try {
    const { makeTestApp } = await import("../core/api/testing");
    const app = await makeTestApp(config);
    await app.close();
    return [];
  } catch (error) {
    const { message, file, line } = describeError(error);
    return [{ kind: "boot", file, line, message }];
  }
};

const tool = (root: string, name: string) =>
  Bun.which(name, { PATH: join(root, "node_modules", ".bin") });

const run = async (cmd: string[], cwd: string) => {
  const proc = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code: await proc.exited, out: `${out}${err}` };
};

const typecheck = async (root: string): Promise<Problem[]> => {
  const tsc = tool(root, "tsc");
  if (!existsSync(join(root, "tsconfig.json")) || !tsc) return [];

  const { code, out } = await run([tsc, "--noEmit", "--pretty", "false"], root);
  if (code === 0) return [];

  const problems: Problem[] = [];
  let parsed = 0;
  for (const line of out.split(/\r?\n/)) {
    const m = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/.exec(line);
    if (m) parsed += 1;
    // Only the project's own files: a path outside it (a linked package) is not its to fix.
    if (m && !m[1]!.startsWith("..") && !m[1]!.includes("node_modules")) {
      problems.push({
        kind: "types",
        file: slash(m[1]!),
        line: Number(m[2]),
        message: `${m[3]} ${m[4]}`,
      });
    }
  }
  if (parsed === 0) {
    return [
      { kind: "types", message: out.trim().split("\n")[0] ?? "tsc failed" },
    ];
  }
  return problems;
};

const lint = async (root: string): Promise<Problem[]> => {
  const biome = tool(root, "biome");
  const configured = ["biome.json", "biome.jsonc"].some((f) =>
    existsSync(join(root, f)),
  );
  if (!configured || !biome) return [];

  const { code, out } = await run(
    [biome, "check", "--max-diagnostics=20"],
    root,
  );
  return code === 0 ? [] : [{ kind: "lint", message: out.trim() }];
};

export const check = async (
  root: string,
  options: { tsc?: boolean; lint?: boolean } = {},
): Promise<{ ok: boolean; problems: Problem[]; ran: string[] }> => {
  const project = await loadProject(root);
  const problems = [...project.problems];
  const ran = ["config", "registered files"];

  if (project.config) {
    const models = project.models.map((m) => m.value);
    const prefixes = models.map((m) => m.prefix);
    problems.push(...duplicates("model", prefixes));
    problems.push(
      ...duplicates(
        "vars",
        project.vars.map((v) => v.value.prefix),
      ),
      ...duplicates(
        "helper",
        project.helpers.map((h) => h.value.name),
      ),
    );
    problems.push(
      ...globalNameProblems([
        ...prefixes.map((name) => ({ kind: "model", name })),
        ...project.vars.map((v) => ({ kind: "vars", name: v.value.prefix })),
        ...project.helpers.map((h) => ({ kind: "helper", name: h.value.name })),
      ]),
    );

    const allowed = new Set([...prefixes, ...BUILT_IN_TARGETS]);
    problems.push(
      ...modelProblems(models, "model", allowed),
      ...modelProblems(
        project.vars.map((v) => v.value),
        "vars",
        allowed,
      ),
    );

    // Written but never registered is the mistake an agent makes most: the file is fine and
    // nothing happens.
    for (const [folder, kind] of [
      ["src/models", "model"],
      ["src/vars", "vars"],
      ["src/helpers", "helper"],
    ] as const) {
      for (const file of await unregistered(
        root,
        folder,
        project.sources[kind],
      )) {
        problems.push({
          kind: "unregistered",
          file,
          message: `Not registered in config.ts (${kind}s: [() => import("./${file.replace(/\.ts$/, "")}")]), so it does nothing.`,
        });
      }
    }
    ran.push("models", "vars");
  }

  problems.push(...(await compileTemplates(root)));
  ran.push("templates");

  // Only when nothing above failed: a boot stops at the first broken file, and the ones already
  // named are the cause.
  if (project.config && problems.length === 0) {
    problems.push(...(await bootProblems(project.config)));
    ran.push("boot");
  }

  if (options.tsc !== false) {
    const found = await typecheck(root);
    if (tool(root, "tsc") && existsSync(join(root, "tsconfig.json")))
      ran.push("tsc");
    problems.push(...found);
  }
  if (options.lint !== false) {
    const found = await lint(root);
    if (tool(root, "biome")) ran.push("biome");
    problems.push(...found);
  }

  return { ok: problems.length === 0, problems, ran };
};

export const formatProblem = (root: string, p: Problem) => {
  const where = p.file
    ? ` ${projectRel(root, join(root, p.file))}${p.line ? `:${p.line}` : ""}`
    : "";
  return `✖ ${p.kind}${where}: ${p.message}`;
};
