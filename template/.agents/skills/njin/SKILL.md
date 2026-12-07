---
name: njin
description: How to build a site with njin (models, vars, pages, config). Use for any task in this project that adds or changes data, pages, settings, routes or behaviour. Read the docs first; do not guess njin APIs.
---

# Building with njin

## 1. Read the docs before you write code

- Index with one line per page: https://njin.run/llms.txt
- All docs in one file: https://njin.run/llms-full.txt (fetch it, search it for what you need)
- Offline, for the installed version: `bunx njin docs` (list) and `bunx njin docs models`

Do not guess an njin API from Laravel, Strapi, Payload or Prisma. If the docs do not say it, it does not exist.

## 2. See what exists

```bash
bunx njin inspect     # models and fields, vars, pages, routes
bunx njin check       # is the project clean right now?
```

## 3. The core loop

**Model** (many records of one kind) in `src/models/post.ts`:

```ts
import { makeModel, text, richtext, relation } from "@njinlabs/njin";
import z from "zod";
import category from "./category";

export default makeModel("post", {
  name: "Post",
  searchFields: ["title"],
  draftable: true, // optional: working copy apart from the live one
  schema: z.object({
    title: text({ label: "Title" }),
    slug: text({ label: "Slug", unique: true }),
    body: richtext({ label: "Body" }),
    category: relation({ label: "Category", labelKey: "name" }, category, (z) => z.optional()),
  }),
});
```

**Register it** in `config.ts`, or it does nothing:

```ts
export default defineConfig({
  models: [() => import("./src/models/category"), () => import("./src/models/post")],
});
```

`bunx njin make:model post` writes the file and the registration. Kinds: model, vars, helper, event, route, page, layout, component.

**Use it in a page** (`src/views/pages/blog/[slug].edge`):

```edge
@let(found = await post.published.read({ filters: { slug: { $eq: params.slug } }, limit: 1 }))
@let(item = found.data[0])
@if(!item)
  {{ abort(404) }}
@end
<h1>{{ item.title }}</h1>
{{{ item.body }}}
```

`show(id)` finds a record by its id; to find one by slug, filter with `read()` as above.

For a REST API and an admin form you write nothing: both come from the model.

**Vars** (one set of values for the whole site: name, footer, SEO defaults) are `makeVars(...)`, registered under `vars:`, and read as `await site.get()` (or `site.published.get()` when draftable). Every field needs a `.default(...)`.

## 3b. Decide before the data exists

- Several languages: set `i18n` in `config.ts` and make the model `i18n: true`, with `localized: true` on the fields that differ. It cannot be added to a model that already has records.
- `draftable: true`: public pages must read `model.published.read()`, not `model.read()`.
- With i18n, public pages pass `locale` (`read({ locale })`).
- A record with its own URL needs a `slug` with `unique: true`.

## 4. Rules that cause most bugs

- A file in `src/models`, `src/vars`, `src/helpers` that `config.ts` does not import does nothing.
- Model and vars methods in templates are async: always `await`.
- `model.create()` does not validate; the API does. In scripts and tests, give it valid data.
- A public page must not call the REST API from the browser (it needs a login). Read on the server with `read()` / `show()` and render in the template.
- Relation fields take an id string, not an object.
- Only edit `config.ts`, `src/`, `tests/`. Never `node_modules/` or `_admin/`.
- Do not invent business facts (prices, addresses, claims). Ask.

## 5. Before you say it works

```bash
bunx njin check                                  # must be clean
bunx njin render /blog --summary --seed rows.json  # status, title, h1, text on the page
bunx njin request GET /api/post --as admin       # the API (401 without --as)
bun run test                                     # a test for the behaviour
```

A test, with the real app on an in-memory database:

```ts
import { afterAll, expect, it } from "bun:test";
import { createTestApp } from "@njinlabs/njin/testing";
import config from "../config";
import post from "../src/models/post";

const app = await createTestApp(config);
afterAll(() => app.close());

it("shows a post", async () => {
  await app.seed(post, { title: "Hello", slug: "hello", body: "<p>Hi</p>" });
  const res = await app.get("/blog/hello");
  expect(res.status).toBe(200);
  expect(await res.text()).toContain("Hello");
});
```

For each endpoint cover: no login (401), no permission (403), invalid input (4xx naming the field), and the happy path. Report what you ran and what it showed. If something fails, say so.
