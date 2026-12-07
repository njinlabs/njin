import { existsSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { definedSchema, isDraftable, isI18n } from "../core/model";
import { toAdminSchema } from "../core/model/admin_schema";
import { getConfig } from "../core/runtime/config";
import { isDraftableVars, isI18nVars } from "../core/vars";
import { fileToRoute } from "../modules/view";
import { loadProject, type ModelLike, type Problem, slash } from "./project";

// `njin inspect`: what a project holds, as data. What an agent reads before it plans: which
// models and fields exist, how they relate, which pages and routes answer, what is configured.

export type FieldInfo = {
  name: string;
  type: string;
  required: boolean;
  // The kind a form draws it as (text, richtext, select, relation, file, ...), when it has one.
  renderAs?: string;
  // The model a relation or file field links to.
  links?: string;
  options?: unknown[];
  localized?: boolean;
};

export type ModelInfo = {
  prefix: string;
  name: string;
  file?: string;
  draftable: boolean;
  i18n: boolean;
  fields: FieldInfo[];
};

const fieldsOf = (model: ModelLike, defined?: z.ZodObject): FieldInfo[] => {
  // An i18n model's own schema holds a language map where a localized field is; what the field is
  // comes from the schema it was defined with.
  const shape = (defined ?? model.validation).shape;
  const schema = toAdminSchema(defined ?? model.validation, {
    forAgent: true,
  }) as {
    properties?: Record<
      string,
      { type?: string | string[]; enum?: unknown[]; format?: string }
    >;
    required?: string[];
  };
  const required = new Set(schema.required ?? []);

  return Object.entries(shape).map(([name, field]) => {
    const meta = (field as z.ZodType).meta() as
      | { renderAs?: string; model?: string; localized?: boolean }
      | undefined;
    const prop = schema.properties?.[name];
    const type = Array.isArray(prop?.type) ? prop.type.join("|") : prop?.type;

    return {
      name,
      type: type ?? "any",
      required: required.has(name),
      ...(meta?.renderAs ? { renderAs: meta.renderAs } : {}),
      ...(meta?.model ? { links: meta.model } : {}),
      ...(prop?.enum ? { options: prop.enum } : {}),
      ...(meta?.localized ? { localized: true } : {}),
    };
  });
};

export const inspect = async (root: string) => {
  const project = await loadProject(root);
  const problems: Problem[] = project.problems;
  const config = project.config ? getConfig() : undefined;

  const models: ModelInfo[] = project.models.map(({ source, value }) => ({
    prefix: value.prefix,
    name: value.name,
    file: source,
    draftable: isDraftable(value),
    i18n: isI18n(value),
    fields: fieldsOf(value, definedSchema(value.prefix)),
  }));

  const vars = project.vars.map(({ source, value }) => ({
    prefix: value.prefix,
    name: value.name,
    file: source,
    draftable: isDraftableVars(value),
    i18n: isI18nVars(value),
    fields: fieldsOf(value),
  }));

  const pages: { route: string; file: string }[] = [];
  const pagesDir = join(root, "src/views/pages");
  if (existsSync(pagesDir)) {
    for await (const file of new Bun.Glob("**/*.edge").scan({
      cwd: pagesDir,
    })) {
      pages.push({
        route: fileToRoute(file),
        file: `src/views/pages/${slash(file)}`,
      });
    }
  }
  pages.sort((a, b) => a.route.localeCompare(b.route));

  const views = (folder: string) => {
    const found: string[] = [];
    const dir = join(root, "src/views", folder);
    if (!existsSync(dir)) return found;
    for (const file of new Bun.Glob("**/*.edge").scanSync({ cwd: dir })) {
      found.push(`${folder}/${slash(file).replace(/\.edge$/, "")}`);
    }
    return found.sort();
  };

  return {
    ok: problems.length === 0,
    problems,
    config: config && {
      port: config.port,
      publicUrl: config.publicUrl ?? null,
      i18n: config.i18n ?? null,
      static: config.static,
      img: config.img,
      permissions: config.permissions,
      adminPlugins: config.adminPlugins,
    },
    models,
    vars,
    helpers: project.helpers.map((h) => h.value.name).sort(),
    pages,
    layouts: views("layouts"),
    components: views("components"),
    routes: project.routes.flatMap(({ source, value }) =>
      (value.routes ?? []).map((r) => ({
        method: r.method,
        path: r.path,
        file: source,
      })),
    ),
    registered: project.registered,
  };
};

export type Inspection = Awaited<ReturnType<typeof inspect>>;

const fieldLine = (f: FieldInfo) =>
  `    ${f.name}${f.required ? "" : "?"}: ${f.renderAs ?? f.type}${f.links ? ` -> ${f.links}` : ""}${f.localized ? " (per language)" : ""}${f.options ? ` [${f.options.join(" | ")}]` : ""}`;

export const formatInspection = (data: Inspection): string => {
  const out: string[] = [];
  const c = data.config;
  if (c) {
    out.push(
      `port ${c.port}${c.i18n ? `, languages ${c.i18n.locales.join("/")} (default ${c.i18n.defaultLocale})` : ""}${c.static.length ? `, static ${c.static.map((s) => s.route).join(" ")}` : ""}`,
    );
  }

  const group = (title: string, items: typeof data.models) => {
    out.push("", `${title} (${items.length})`);
    for (const m of items) {
      const flags = [m.draftable && "draftable", m.i18n && "i18n"].filter(
        Boolean,
      );
      out.push(
        `  ${m.prefix}  "${m.name}"${flags.length ? ` [${flags.join(", ")}]` : ""}  ${m.file ?? ""}`,
        ...m.fields.map(fieldLine),
      );
    }
  };
  group("models", data.models);
  group("vars", data.vars);

  out.push("", `pages (${data.pages.length})`);
  for (const p of data.pages) out.push(`  ${p.route}  ${p.file}`);
  if (data.layouts.length) out.push("", `layouts: ${data.layouts.join(", ")}`);
  if (data.components.length)
    out.push(`components: ${data.components.join(", ")}`);
  if (data.helpers.length) out.push(`helpers: ${data.helpers.join(", ")}`);
  if (data.routes.length) {
    out.push("", `routes (${data.routes.length})`);
    for (const r of data.routes)
      out.push(`  ${r.method} ${r.path}  ${r.file ?? ""}`);
  }
  if (data.problems.length) {
    out.push("", "problems (run `njin check` for the full list)");
    for (const p of data.problems) out.push(`  ✖ ${p.kind}: ${p.message}`);
  }
  return out.join("\n");
};
