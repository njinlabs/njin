# Models

## Defining a model

```ts
// src/models/post.ts
import { makeModel, text, richtext, date, email, numeric, boolean, select, object, array, file, multiFile, relation, relationMany } from "@njinlabs/njin";
import z from "zod";

const post = makeModel("post", {
  name: "Post", // display name for admin panel
  // Fields used for fuzzy search. "author.name" reaches one level into a relation field
  // (author must be relation/relationMany/file/multiFile) — throws at makeModel() call
  // time if "author" isn't a relation field, or if the target field doesn't exist.
  searchFields: ["title", "body", "author.name"],
  schema: z.object({
    // --- Data types ---
    title: text({ label: "Title" }),
    slug: text({ label: "Slug", unique: true }), // unique: true → rejects duplicates with 409 before insert
    body: richtext({ label: "Body" }), // rich text editor, stores raw HTML — render with {{{ }}}, not {{ }}
    date: date({ label: "Date" }),
    email: email({ label: "Email" }),
    price: numeric({ label: "Price" }),
    isFeatured: boolean({ label: "Featured?" }, (z) => z.default(false)),
    status: select({ label: "Status" }, ["DRAFT", "PUBLISH"]),

    // Chained validators work on text/email/date/richtext too — the rule callback
    // receives the underlying Zod type (ZodString, ZodEmail, ...), not a wrapper:
    // title: text({ label: "Title" }, (z) => z.min(3).max(100)),

    // Nested object
    seo: object(
      { label: "SEO" },
      {
        metaTitle: text({ label: "Meta Title" }),
        metaDescription: text({ label: "Meta Description" }),
      },
    ),

    // Array of primitives
    tags: array({ label: "Tags" }, text({ label: "Tag" })),

    // Array with validation
    images: array({ label: "Images" }, text({ label: "URL" }), (z) => z.min(1)),

    // Single file upload
    thumbnail: file({ label: "Thumbnail" }),

    // Multiple file upload
    gallery: multiFile({ label: "Gallery" }),

    // Relation (foreign key → another model)
    author: relation({ label: "Author", labelKey: "name" }, user),

    // Relation with validation
    category: relation({ label: "Category", labelKey: "title" }, category, (z) => z.optional()),

    // Many relations
    tags: relationMany({ label: "Tags" }, tag),
  }),
});

export default post;
```

Every record also gets `id`, `createdAt`, `updatedAt` and `createdBy` (the user who made it) for free. Don't declare a field named `createdBy` — the name is reserved, and the server fills it in.

## Data types

`text`, `email`, `richtext`, `numeric`, `boolean`, `date`, `select`, `array`, `object`, `relation`, `relationMany`, `file`, `multiFile`.

- `richtext` is a plain string field (HTML) under the hood — identical contract to `text`, just a different `renderAs` for the admin panel's editor widget. Render with `{{{ item.body }}}` (unescaped), same as any other trusted HTML field.
- `boolean` maps straight to a JSON boolean — no coercion from `"true"`/`"on"` strings, the API expects a real `true`/`false` in the request body.
- Any field can take `unique: true` in its meta (e.g. `text({ label: "Slug", unique: true })`). Enforced in application code (a pre-insert check), not a DB-level index. Violating it returns `409` with `{ message, field }` from both `POST` and `PUT`. There's a small race-condition window between two concurrent requests — acceptable trade-off, not closed by design.

## Registering a model

```ts
// config.ts  ← project root
import { defineConfig } from "@njinlabs/njin/config";

export default defineConfig({
  models: [() => import("./src/models/post"), () => import("./src/models/category"), () => import("./src/models/product")],
});
```

> Registering a model auto-generates: `GET/POST /api/{prefix}`, `GET/PUT/DELETE /api/{prefix}/:id`, and its schema in `GET /api/schema`.

## Draft & publish (optional, per model)

Add `draftable: true` to `makeModel`. Records then carry `status` (`"draft"` | `"published"` | `"changed"`) and `publishedAt`. Editing a published record leaves the live copy alone — edits only change the working copy, and the status becomes `"changed"` until you publish.

- `model.read()` / `model.show(id)` → working copies (everything; this is what the admin panel edits).
- `model.published.read()` / `model.published.show(id)` → the live copies. **Use these in public templates and routes** — nothing filters drafts out for you.
- `await model.publish(id)`, `unpublish(id)` (keeps the working copy as a draft), `discard(id)` (drops unpublished edits).
- A draft list: `model.read({ filters: { status: "draft" } })`.
- Hooks: `afterPublish(model, fn)`, `afterUnpublish(model, fn)`.
- Do not name a schema field `status` or `publishedAt` on a draftable model. Live copies live in the `_published_{prefix}` table, created automatically.

```edge
@let(result = await post.published.read({ sort: publishedAt, order: desc }))
```

## Languages (i18n, optional, per model)

Needs `i18n: { locales: ["id", "en"], defaultLocale: "id" }` in `config.ts`. **Set it up when the model is created** — converting a model or vars group that already has data to i18n (or marking an existing field `localized`) is not supported: there is no migration, and the old records would not appear in `read({ locale })`. On a model: `i18n: true`, and `localized: true` in the meta of each field that differs per language — any field type, arrays and objects included; without it a field is the same in every language (a `relation()` / `relationMany()` is never localized itself — it follows the language of the model it points at; a `file()` / `multiFile()` can be localized).

- Write a localized field as an object keyed by language: `title: { id: "Tentang", en: "About" }` (a localized array: `faq: { id: [...], en: [...] }`, a localized object: `meta: { en: { title: "..." } }`, merged key by key within that language; a shared `object()` is merged key by key in every language). Shared fields are written as usual. On update a language you leave out is untouched.
- `model.read({ locale: "en", filters, sort, search })` and `model.show(id, { locale: "en" })` return flat records of one language (`id` is the record's id, `locale` is set). Only records that have that language are listed; missing localized values fall back to the default locale (`fallback: false` disables it). **Use this in public templates.**
- `model.read()` / `model.show(id)` with no locale return every language: a localized field is `{ id: "...", en: "..." }`. This is what the admin panel edits.
- `model.removeLocale(id, "en")` deletes one language (never the last).
- A localized `unique: true` field is unique within a language.
- **Links follow the target.** A relation to a model without `i18n` is the same in every language. A relation to a model with `i18n` comes back as that record in the language being read: `article.read({ locale: "en" })` → `category` is the English category (its default-language row when it has no English one; `fallback: false` keeps only the shared row), and with no locale it is the default language. Any model reads it this way, i18n or not: `post.read({ locale })`, `post.show(id, { locale })`. `select: ["category.name"]` picks that field of the related record in the language being read; `searchFields: ["category.name"]` matches the text of that language, or of every language when no `locale` is given.
- A file per language: `cover: file({ label: "Cover", localized: true })`, written `cover: { id: fileA, en: fileB }`.
- With `draftable: true` too, each language is drafted and published on its own: `model.publish(id, { locale: "en" })` (also `unpublish`, `discard`; no locale = every language the record has). Each language has its own `status`, so `model.show(id).status` is `{ id: "draft", en: "published" }`. Read what is live with `model.published.read({ locale: "en", ... })` / `model.published.show(id, { locale })` — a locale is required, and nothing is filtered for you. Over the API: `POST /api/{prefix}/:id/publish?locale=en`.

```edge
@let(result = await article.read({ locale: 'en', filters: { slug: params.slug } }))
```

## Complete working example — copy and adapt

```ts
// src/models/article.ts  ← create this file
import { makeModel, text, date, select, file, relation } from "@njinlabs/njin";
import z from "zod";
import category from "./category";

const article = makeModel("article", {
  name: "Article",
  searchFields: ["title"],
  schema: z.object({
    title: text({ label: "Title" }),
    body: text({ label: "Body" }),
    slug: text({ label: "Slug" }),
    status: select({ label: "Status" }, ["DRAFT", "PUBLISH"]),
    thumbnail: file({ label: "Thumbnail" }),
    publishedAt: date({ label: "Published At" }),
    category: relation({ label: "Category", labelKey: "title" }, category),
  }),
});

export default article;
```

```ts
// config.ts  ← edit this file, add your model
import { defineConfig } from "@njinlabs/njin/config";

export default defineConfig({
  models: [() => import("./src/models/article"), () => import("./src/models/category")],
});
```
