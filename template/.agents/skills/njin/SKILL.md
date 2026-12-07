---
name: njin
description: How to build with njin (models, vars, pages, config) and the mistakes that recur. Use for any task in this project that adds or changes data, pages, settings, routes or behaviour. Read the docs; do not guess njin APIs.
---

# Building with njin

## Docs

- One line per page: https://njin.run/llms.txt. Everything in one file: https://njin.run/llms-full.txt (fetch it and search it).
- Offline, for the installed version: `bunx njin docs` (list), `bunx njin docs <page>`, `bunx njin docs --search <words>`.

njin is not Laravel, Strapi, Payload or Prisma. If the docs do not say it, it does not exist.

## The loop

A model, registered, used in a page. `bunx njin make:model post` writes the file and the registration; then edit it.

```ts
// src/models/post.ts
import { makeModel, text, richtext, relation } from "@njinlabs/njin";
import z from "zod";
import category from "./category";

export default makeModel("post", {
  name: "Post",
  searchFields: ["title"],
  draftable: true,
  schema: z.object({
    title: text({ label: "Title" }),
    slug: text({ label: "Slug", unique: true }),
    body: richtext({ label: "Body" }),
    category: relation({ label: "Category", labelKey: "name" }, category, (z) => z.optional()),
  }),
});
```

```ts
// config.ts
export default defineConfig({
  models: [() => import("./src/models/category"), () => import("./src/models/post")],
});
```

```edge
{{-- src/views/pages/blog/[slug].edge --}}
@let(found = await post.published.read({ filters: { slug: { $eq: params.slug } }, limit: 1 }))
@let(item = found.data[0])
@if(!item)
  {{ abort(404) }}
@end
<h1>{{ item.title }}</h1>
{{{ item.body }}}
```

The REST API and the admin form come from the model; you write neither. Settings for the whole site (name, footer, SEO defaults) are `makeVars`, registered under `vars:`, read as `await site.get()` (`site.published.get()` when draftable).

## Decide before the data exists

- More than one language: `i18n` in `config.ts`, `i18n: true` on the model, `localized: true` on the fields that differ. It cannot be added to a model that already has records.
- `draftable: true`: public pages read `model.published.read()`, not `model.read()`. With i18n, pass `locale`.
- A record with its own URL needs a `slug` with `unique: true`.

## Mistakes that recur

- A file in `src/models`, `src/vars`, `src/helpers` that `config.ts` does not import does nothing. `check` reports it.
- Model and vars methods in templates are async: `await` them.
- `show(id)` finds by id. To find by slug, filter with `read()`.
- `model.create()` does not validate; the API does. In scripts and tests give it valid data.
- A public page does not call the REST API from the browser (it needs a login). Read on the server and render in the template.
- A relation field takes an id string, not an object.
- Do not invent business facts (prices, addresses, claims). Ask.

## Verify

`bun run check` (njin check and the tests). `bunx njin render /path --summary` for a page. `bunx njin request GET /api/x --as admin` for an API. For each endpoint cover: no login (401), no permission (403), invalid input (4xx naming the field), and the happy path. `bunx njin docs operations/testing` has `createTestApp`. Report what you ran and what it showed; if something fails, say so.
