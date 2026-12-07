# njin — Claude Code Reference

njin generates a full REST API, admin panel schema, and SSR website from a single Zod model definition. Stack: Bun + Elysia + SurrealDB (embedded) + EdgeJS + Vite + Tailwind CSS v4 + Alpine.js.

---

## IMPORTANT — Read this before doing anything

`@njinlabs/njin` lives in `node_modules/@njinlabs/njin` — there is no framework source in this project to read or modify. Everything you need to know about it is in this file.

**When asked to add a feature, only ever create/edit:**

1. `config.ts` — root-level config: register models, vars, helpers, events, routes, plugins, db, file adapter, logger streams, port, img hosts
2. `src/models/*.ts` — new model files
3. `src/vars/*.ts` — new vars (singleton settings) groups
4. `src/helpers/*.ts` — new template helper functions
5. `src/events/**/*.ts` — event definitions and listeners
6. `src/views/pages/*.edge` — new pages
7. `src/views/layouts/*.edge` — layouts
8. `src/views/components/*.edge` — components
9. `src/client/main.ts`, `src/client/app.css` — frontend

Plugins are factories (usually from an npm package, or a folder made by `bunx njin plugin:create <name>` in `src/plugins/`) registered directly in `config.ts`'s `plugins: []`.

**Imports:**

- Model-building helpers (`makeModel`, `text`, `relation`, ...) come from the `"@njinlabs/njin"` package itself — no path alias needed: `import { makeModel, text } from "@njinlabs/njin";`
- `defineConfig` comes from `"@njinlabs/njin/config"`; built-in file adapters come from `"@njinlabs/njin/adapters/bun_filesystem"` and `"@njinlabs/njin/adapters/s3"`.
- `logger()` (pino) comes from `"@njinlabs/njin/logger"` — use it instead of `console.*` inside handlers, hooks and events so output reaches the configured log streams. Call it inside functions, not at file top level.
- Everything else (your own model files, `config.ts`, etc.) uses plain relative imports, same as any other TypeScript project.

---

## Your working directories

- `config.ts` — root config (models, vars, helpers, events, routes, plugins, db, file adapter, logger streams, port, img hosts)
- `src/models/` — data models
- `src/vars/` — singleton settings groups (site name, SEO meta, feature toggles, ...)
- `src/helpers/` — stateless functions exposed as Edge template globals
- `src/events/` — event definitions and listeners
- `src/views/pages/` — page templates (file-based routing)
- `src/views/layouts/` — layout templates
- `src/views/components/` — reusable EdgeJS components
- `src/views/errors/` — optional custom error pages (`404.edge`, `403.edge`, `500.edge`, etc.)
- `src/client/main.ts` — frontend entry point
- `src/client/app.css` — Tailwind CSS (already set up)
- `_admin/` — admin panel SPA, downloaded by `njin create` and refreshed by `njin update` (`njin update --admin` for the panel only) — served at `/_admin`, no setup needed

---

## Models

### Defining a model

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

### Data types

`text`, `email`, `richtext`, `numeric`, `boolean`, `date`, `select`, `array`, `object`, `relation`, `relationMany`, `file`, `multiFile`.

- `richtext` is a plain string field (HTML) under the hood — identical contract to `text`, just a different `renderAs` for the admin panel's editor widget. Render with `{{{ item.body }}}` (unescaped), same as any other trusted HTML field.
- `boolean` maps straight to a JSON boolean — no coercion from `"true"`/`"on"` strings, the API expects a real `true`/`false` in the request body.
- Any field can take `unique: true` in its meta (e.g. `text({ label: "Slug", unique: true })`). Enforced in application code (a pre-insert check), not a DB-level index. Violating it returns `409` with `{ message, field }` from both `POST` and `PUT`. There's a small race-condition window between two concurrent requests — acceptable trade-off, not closed by design.

### Registering a model

```ts
// config.ts  ← project root
import { defineConfig } from "@njinlabs/njin/config";

export default defineConfig({
  models: [() => import("./src/models/post"), () => import("./src/models/category"), () => import("./src/models/product")],
});
```

> Registering a model auto-generates: `GET/POST /api/{prefix}`, `GET/PUT/DELETE /api/{prefix}/:id`, and its schema in `GET /api/schema`.

### Draft & publish (optional, per model)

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

### Languages (i18n, optional, per model)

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

### Complete working example — copy and adapt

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

---

## Vars — user-editable settings

Singleton settings objects (site name, SEO meta, feature toggles, ...) — unlike a model, there's no list of records, just one object per group.

```ts
// src/vars/general.ts
import { makeVars, text, boolean } from "@njinlabs/njin";
import z from "zod";

const general = makeVars("general", {
  name: "General",
  schema: z.object({
    // Every field needs a .default(...) — get() must always return a complete
    // object even before anything has ever been saved.
    siteName: text({ label: "Site Name" }, (z) => z.default("My Site")),
    maintenanceMode: boolean({ label: "Maintenance Mode" }, (z) => z.default(false)),
  }),
});

export default general;
```

```ts
// config.ts
export default defineConfig({
  vars: [() => import("./src/vars/general")],
});
```

> Registering a vars group auto-generates `GET/PUT /api/vars/{name}` and its schema under `vars` in `GET /api/schema`.

Available in templates as global async functions — only `get()`/`update()` (and the draft/language methods below), not the full model method set:

```edge
@let(settings = await general.get())
<title>{{ settings.siteName }}</title>
```

### Languages and drafts (optional, per group)

`makeVars(..., { i18n: true, draftable: true })`. `i18n: true` needs `i18n` in `config.ts` and at least one field with `localized: true` (not a relation/file); `draftable: true` gives a live copy apart from the working one.

- `group.update({ tagline: { en: "Welcome" } })` — a localized field is an object keyed by language; a language you leave out is untouched, `null` clears one.
- `group.get()` — working copy, every language (`tagline: { id, en }`); `group.get({ locale: "en" })` — one language, flat, falling back to the default language.
- `group.published.get({ locale: "en" })` — what is live. **Use this in public templates.** Nothing is live until `publish()`, so it reads as the `.default()`s.
- `group.publish({ locale })`, `unpublish({ locale })`, `discard({ locale })` — `locale` is one code, a list, or omitted for every language. `group.get().status` is `{ id: "draft", en: "published" }` (a plain string without i18n).
- Do not name a field `status` or `publishedAt` on a draftable group.
- API: `GET /api/vars/{name}?locale=en`, `GET /api/vars/{name}/published`, `POST /api/vars/{name}/publish|unpublish|discard?locale=en`.

```edge
@let(site = await general.published.get({ locale }))
```

---

## Helpers — custom template functions

A plain, stateless function registered as an Edge global — no DB record, no auto-generated REST endpoint, just a function callable from any `.edge` template.

```ts
// src/helpers/format_date.ts
import { defineHelper } from "@njinlabs/njin";

export default defineHelper("formatDate", (date: string, format = "DD MMM YYYY") => {
  // ... format `date` and return a string
});
```

```ts
// config.ts
export default defineConfig({
  helpers: [() => import("./src/helpers/format_date")],
});
```

Use it directly in a template — no `await` needed for a synchronous `fn` (an `async` `fn` works too, called with `await` like any other async global):

```edge
<p>{{ formatDate(post.createdAt) }}</p>
```

---

## Events

A type-safe event bus for fan-out notifications (e.g. "an order was paid") — different from model hooks (`beforeCreate`/`afterCreate`/...): hooks are scoped to one model and can abort the operation by throwing, while events are fire-and-forget — a listener that throws is logged but never stops other listeners or the dispatching code.

`makeEvent()` has no name — dispatch and listen are correlated by sharing the same instance (not a string key), so always define one event in one canonical file and import it wherever needed:

```ts
// src/events/order_paid.ts
import { makeEvent } from "@njinlabs/njin";

const orderPaid = makeEvent<{ orderId: string; total: number }>();

export default orderPaid;
```

```ts
// src/events/listeners/send_receipt.ts
import orderPaid from "../order_paid";

orderPaid.listen(async (payload) => {
  // errors here are caught and logged, never bubble back to the dispatcher
});
```

Register the listener file in `config.ts` so it's imported (and its `.listen()` call runs) at boot:

```ts
// config.ts
export default defineConfig({
  events: [() => import("./src/events/listeners/send_receipt")],
});
```

Dispatch from anywhere, e.g. composing with a model's `afterCreate` hook:

```ts
import { afterCreate } from "@njinlabs/njin";
import orderPaid from "../events/order_paid";

afterCreate(order, (record) => {
  orderPaid.dispatch({ orderId: record.id, total: record.total });
});
```

---

## Plugins

A plugin bundles models/vars/hooks/events/routes into one reusable, installable npm package — like a self-contained njin app that extends whatever project installs it.

```ts
// config.ts
import myPlugin from "my-plugin";

export default defineConfig({
  // The factory is called directly (not wrapped in another thunk), same as adapters.file:
  plugins: [myPlugin({ apiKey: process.env.MY_PLUGIN_KEY! })],
});
```

Everything a plugin contributes is merged in ahead of your own project's models/vars/hooks/events/routes — your project's own registrations always run after and can build on top of what the plugin sets up. Only reach for this when explicitly asked to build a reusable plugin — most feature requests belong in the project's own `src/models`, `src/vars`, `src/helpers`, `src/events` files instead.

A plugin can also have an admin side (`admin: [import.meta.resolve("./admin/index.tsx")]`, a file that default-exports `defineAdminPlugin(...)` from `@njinlabs/njin-admin/sdk`) and its own `permissions`; both are accepted by `defineConfig` too. `bunx njin plugin:create <name>` scaffolds one in the project (it prints how to register it in `config.ts`; it needs `@njinlabs/njin-admin` in `package.json`), and `bunx njin create --plugin <dir>` scaffolds a package to publish one from.

---

## File-based routing

Files in `src/views/pages/` map to routes:

```
pages/index.edge            → GET /
pages/about.edge            → GET /about
pages/blog/index.edge       → GET /blog
pages/blog/[slug].edge      → GET /blog/:slug
pages/portfolio/[id]/index.edge  → GET /portfolio/:id
```

---

## EdgeJS templates

### Layout

```edge
{{-- src/views/layouts/main.edge --}}
<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{{ await $slots.title?.() ?? 'Site' }}}</title>
  {{{ await vite.asset('src/client/main.ts') }}}
</head>
<body class="bg-white text-slate-900 antialiased">
  {{{ await $slots.main() }}}
</body>
</html>
```

### Complete page templates — copy and adapt

```edge
{{-- src/views/pages/blog/index.edge — list page --}}
@component('layouts/main')
  @slot('title')
    Blog
  @end

  @slot('main')
    @let(page = Number(query.page || 1))
    @let(result = await article.read({
      filters: { status: { $eq: 'PUBLISH' } },
      sort: 'publishedAt',
      order: 'desc',
      limit: 12,
      page: page,
    }))

    <div class="max-w-6xl mx-auto px-6 py-16">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        @each(item in result.data)
          <a href="/blog/{{ item.id }}" class="group block">
            <h2 class="font-semibold group-hover:text-violet-600 transition-colors">{{ item.title }}</h2>
            <time class="text-sm text-slate-400">{{ item.publishedAt }}</time>
          </a>
        @end
      </div>

      {{-- Pagination --}}
      @if(result.meta.pageCount > 1)
        <div class="flex gap-2 mt-12">
          @each(p in Array.from({ length: result.meta.pageCount }, (_, i) => i + 1))
            <a href="?page={{ p }}" class="{{ p === result.meta.page ? 'bg-violet-600 text-white' : 'text-slate-600' }} px-3 py-1 rounded">{{ p }}</a>
          @end
        </div>
      @end
    </div>
  @end
@end
```

```edge
{{-- src/views/pages/blog/[slug].edge — detail page --}}
@component('layouts/main')
  @slot('title')
    {{ item.title }}
  @end

  @slot('main')
    @let(item = await article.show(params.slug))

    <article class="max-w-3xl mx-auto px-6 py-16">
      <h1 class="text-4xl font-bold mb-4">{{ item.title }}</h1>
      <time class="text-slate-400">{{ item.publishedAt }}</time>
      <div class="mt-8 prose">{{{ item.body }}}</div>
    </article>
  @end
@end
```

### Template globals (available in every template)

| Global                    | Type                     | Description                                                        |
| ------------------------- | ------------------------ | ------------------------------------------------------------------ |
| `params`                  | `Record<string, string>` | URL params — `params.slug`                                         |
| `query`                   | `Record<string, string>` | Query string — `query.page`                                        |
| `request.path`            | `string`                 | Current path — `/blog`                                             |
| `request.url`             | `string`                 | Full URL                                                           |
| `vite.asset(entry)`       | `string`                 | Inject Vite JS/CSS — `{{{ vite.asset('src/client/main.ts') }}}`    |
| `vite.static(path)`       | `string`                 | URL to file in `/static` — `vite.static('logo.png')`               |
| `imgOptimize(url, opts?)` | `string`                 | Optimized WebP URL — `imgOptimize(item.thumbnail.url, { w: 800 })` |
| `abort`                   | function                 | Throw HTTP error — `abort(404)`, `abort(404, 'Not found')`         |
| Each registered model     | async functions          | `post`, `category`, etc.                                           |

### Model methods in templates (all async, use await)

```edge
{{-- List with options --}}
@let(result = await post.read({ page: 1, limit: 10, sort: 'createdAt', order: 'desc' }))
{{-- result.data → array, result.meta → { total, page, limit, pageCount } --}}

{{-- Single record (auto-fetches relations) --}}
@let(item = await post.show(params.id))
@if(!item){{ abort(404) }}@end

{{-- With search --}}
@let(result = await post.read({ search: query.q }))
```

### read() options

```ts
post.read({
  page: 1, // default: 1
  limit: 20, // default: 20, max: 100
  sort: "title", // field name in schema, or "id" / "createdAt" / "updatedAt"
  order: "asc", // 'asc' | 'desc'
  search: "hello", // fuzzy search on searchFields
  populate: ["author", "thumbnail"], // relation fields to fetch
  populate: "none", // skip all relation fetching
  select: ["title", "slug"], // return only these fields ("id" is always included)
  select: ["title", "author.name"], // fields of a related record ("relation.field", one level; "id" always included)
  filters: {
    status: "PUBLISH", // shorthand equality
    status: { $eq: "PUBLISH" }, // explicit equality
    title: { $contains: "hello" }, // case-insensitive contains
    title: { $startsWith: "intro" }, // starts with
    price: { $gt: "100" }, // greater than
    price: { $gte: "100" }, // greater than or equal
    price: { $lt: "1000" }, // less than
    price: { $lte: "1000" }, // less than or equal
    status: { $ne: "DRAFT" }, // not equal
    tags: { $in: "javascript" }, // array contains value
  },
});
```

Over HTTP, `filters`/`populate` are query params using standard bracket notation (works out of the box with Axios, `qs`, jQuery, etc. — no JSON-encoding needed):

```
GET /api/post?filters[status]=PUBLISH
GET /api/post?filters[price][$gte]=100&filters[status][$ne]=DRAFT
GET /api/post?sort=createdAt&order=desc
GET /api/post?select=title,slug,createdAt
GET /api/post?select=title,author.name,tags.label
```

### EdgeJS syntax reference

```edge
{{-- Variable --}}
{{ variable }}          {{-- escaped --}}
{{{ rawHtml }}}         {{-- unescaped (safe HTML) --}}

{{-- Assign variable --}}
@let(name = 'value')
@let(result = await post.read({}))

{{-- Conditionals --}}
@if(condition)
@elseif(otherCondition)
@else
@end

{{-- Loop --}}
@each(item in array)
  {{ item.title }}
@end

{{-- Include --}}
@include('partials/header')

{{-- Component with slots --}}
@component('components/card', { title: item.title })
  @slot('body')
    content
  @end
@end

{{-- Active nav helper --}}
<a class="{{ request.path === '/about' ? 'active' : '' }}" href="/about">About</a>
```

---

## Static assets

Put files in `/static`. In dev they are served by Vite at their original URL. On `bun build` Vite copies them to `/public`.

Use `vite.static()` in templates — never hardcode paths or ports:

```edge
<img src="{{ vite.static('logo.svg') }}" />
<link rel="icon" type="image/svg+xml" href="{{ vite.static('favicon.svg') }}" />
```

A new project starts with the njin `favicon.svg` and `logo.svg` in `/static`; replace them with the site's own.

---

## Image optimization

Endpoint `GET /img` converts any image to WebP on-the-fly. Output is cached by the browser via `Cache-Control: immutable`.

| Param | Required | Default  | Description      |
| ----- | -------- | -------- | ---------------- |
| `url` | ✓        | —        | Source image URL |
| `w`   |          | original | Width in px      |
| `h`   |          | original | Height in px     |
| `q`   |          | `80`     | Quality 1–100    |

Resize preserves aspect ratio (`fit: inside`) and never upscales.

**Allowed sources:**

- Relative paths (`/api/file/...`) — always allowed
- Same hostname as the request — always allowed (works in dev and production automatically)
- `localhost` / `127.0.0.1`, and this machine's own network addresses — allowed outside production (covers the Vite dev server, also when a page is opened from a phone)
- Other external hosts — must be listed in `config.ts`'s `img.hosts`

Use `imgOptimize()` in templates:

```edge
{{-- Resize only --}}
<img src="{{ imgOptimize(item.thumbnail.url, { w: 800 }) }}" />

{{-- Resize + quality --}}
<img src="{{ imgOptimize(item.thumbnail.url, { w: 800, q: 85 }) }}" />

{{-- OG image with fixed dimensions --}}
<meta property="og:image" content="{{ imgOptimize(item.thumbnail.url, { w: 1200, h: 630 }) }}" />

{{-- WebP-only, no resize --}}
<img src="{{ imgOptimize(item.thumbnail.url) }}" />
```

---

## Frontend (Tailwind + Alpine.js)

Tailwind v4 — utility classes, no config file. Alpine.js v3 — inline directives.

```edge
{{-- Alpine component --}}
<div x-data="{ open: false }">
  <button @click="open = !open">Toggle</button>
  <div x-show="open" x-transition>Content</div>
</div>

{{-- Alpine with fetch --}}
<div x-data="{ items: [] }" x-init="items = await (await fetch('/api/post')).json()">
  <template x-for="item in items.data">
    <div x-text="item.title"></div>
  </template>
</div>
```

Add custom JavaScript/CSS in `src/client/main.ts` and `src/client/app.css`.

---

## API reference

All endpoints require `Authorization: Bearer <token>` header (a browser session may send the HttpOnly `njin_session` cookie that login sets instead; on it, requests that change data also need an `X-Requested-With` header), and the token's user must be allowed to do what they ask by their access groups (`403`; a record that is someone else's under an `own` grant is `404`) — see [Access control](#access-control).

```
GET    /img?url=&w=&h=&q=         → image/webp  (no auth required, browser-cached)

GET    /api/setup/status          → { needsSetup: bool }
POST   /api/setup                 → { data: { token, user } }   first-run only

POST   /api/auth/login            → { data: { token, user } }
GET    /api/auth/check-token      → { data: user }
DELETE /api/auth/logout
GET    /api/auth/permissions      → { data: [{ resource, scoped, actions: { read: "all" | "own" | "ref", ... } }] }   what the caller may do

GET    /api/token                 → { data: [...] }   your sessions, personal tokens and connected apps (session only)
POST   /api/token                 → { data: { ..., token } }   body: { name, scopes?: ["article:read", ...] } — the token is shown once
DELETE /api/token/:id

GET    /api/access_group          → { data: [...], meta: {...} }   (session only; same shape as /api/{prefix})
POST   /api/access_group          → { data: {...} }   body: { name, description?, grants: ["article:*:own", ...] } — 422 lists the invalid grants
GET    /api/access_group/:id      PUT /api/access_group/:id      DELETE /api/access_group/:id
                                     409 on a change that would leave nobody with full access
GET    /api/access/catalog        → { data: [{ resource, actions, scoped }] }   every resource and action a grant can name here

GET    /api/oauth/authorize       → what the admin's consent page shows; POST decides — { data: { redirect } } (session only; the page itself is the admin's, at /_admin/oauth/authorize)
GET    /api/oauth/consents        → { data: [...] }   apps the user connected over OAuth (session only)
PUT    /api/oauth/consents/:id    → body: { scopes } — narrow an app; DELETE disconnects it and its tokens

GET    /api/schema                → schema for the admin panel — only the models and vars the caller has access to

GET    /api/{prefix}              → { data: [...], meta: { total, page, limit, pageCount } }
POST   /api/{prefix}              → { data: {...} }
GET    /api/{prefix}/:id          → { data: {...} }   (relations auto-fetched)
                                     i18n models: ?locale=en for one language (flat), ?fallback=false; GET /api/{prefix}?locale=en likewise
DELETE /api/{prefix}/:id/locale/:locale → { data: {...} }   i18n models only; 409 for the last language
PUT    /api/{prefix}/:id          → { data: {...} }
DELETE /api/{prefix}/:id          → { data: {...} }
POST   /api/{prefix}/:id/publish   → { data: {...} }   draftable models only; also /unpublish and /discard
                                     (404 if the record is missing, 409 on /discard when it was never published)
                                     422 on validation error, 409 if a `unique: true` field collides

GET    /api/file                  → { data: [...], meta: {...} }   (search/page/limit/sort/order — no filters)
POST   /api/file                  → { data: { id, url, name, size, type } }   (multipart, field name "file")
DELETE /api/file/:id
GET    /uploads/*                 → uploaded file bytes (no auth — public URLs; only mounted when the configured file
                                     adapter has a `dir`, e.g. the default filesystem adapter. S3-backed adapters serve
                                     files from their own public URL instead.)

GET    /api/user                  → { data: [...], meta: {...} }   (same shape as /api/{prefix}, password always stripped)
POST   /api/user                  → { data: {...} }   body: { name, email, password, groups? } — password is hashed server-side; `groups` needs `access_group:update` too
                                     /api/user needs a session token and the `user` grants
GET    /api/user/:id              → { data: {...} | null }
PUT    /api/user/:id              → { data: {...} }
DELETE /api/user/:id              → { data: {...} }   400 if deleting your own account (setup is permanently locked after first user)

GET    /api/analytics/summary     → { data: { totalPageviews, uniqueVisitors } }
GET    /api/analytics/by-country  → { data: [{ country, count }] }
GET    /api/analytics/by-referrer → { data: [{ referrer, count }] }
GET    /api/analytics/by-page     → { data: [{ path, count }] }
GET    /api/analytics/timeseries  → { data: [{ date, count }] }
                                     query: from, to (full ISO datetime, required if filtering — date-only strings are rejected),
                                     path, interval ("day" | "hour", default "day")
                                     Pageviews are tracked automatically for every rendered .edge page — no setup needed.
                                     Visitor IP is never stored; only the resolved country + a daily-rotating hash for uniqueVisitors.
```

---

## Access control

Nobody can do anything just by having an account. A user is in any number of **access groups**; each group holds **grants**, and the user can do whatever their groups grant, added together (no "deny"). The first admin is put in the built-in **Full access** group (`*:*:all`).

A grant is `<resource>:<action>[:<scope>]`:

```
post:*:own          # every action on posts, only ones the user created
post:read:all       # read every post   (post:read means the same)
post:publish        # publish / unpublish — draftable models only
category:read       # read categories whole
vars.general:read   # a vars group: read | write (publishing counts as writing)
file:create:own     # resources: a model prefix, vars.<prefix>, file, user, access_group, analytics
*:*:all             # everything
```

- `own` means `createdBy` is the caller. Someone else's record is `404`. Records with no `createdBy` (seeded, or older) need `all`. Vars groups have no owner and only take `all`.
- Being allowed to read, create or update `post` also lets the user *pick* what it links to: for `category` they get a **reference** — each record's id and label (the relation's `labelKey`, else the first search field), nothing more — and `category` expanded inside a post is cut down the same way. Add `category:read` for the rest. This follows from your relations; there is nothing to configure.
- Groups are managed over `/api/access_group` (or the admin panel). A grant is validated against `/api/access/catalog`. Assigning a user to groups needs `access_group:update`, and nobody may be left without full access.
- Personal and OAuth tokens carry **scopes** (`<resource>:<action>`, `*` allowed) and can never do more than the user they belong to. Only a session token manages users, groups and tokens.
- Access is worked out on every request, so changing a group or removing a user is effective immediately, agents included.
- Code you write (hooks, helpers, templates, custom MCP tools) calls the model directly and is **not** checked: it is yours to guard. In a custom MCP tool, `handler(args, { can })` gives `can("post", "update")`.

### Protecting your own routes

The `auth` option is enforced on a route file's routes at runtime, but TypeScript only knows it (and types `principal`/`user` in the handler) once the file does `.use(authPlugin)`. Add it to every route file that uses `auth`.

```ts
import { authPlugin } from "@njinlabs/njin/auth";
import Elysia from "elysia";

export default new Elysia({ prefix: "/api/report" })
  .use(authPlugin)
  .get("/", ({ principal, user }) => ({ data: user }), {
    auth: { mcp: true, can: ["post", "read"] },
  });
```

- `auth: true`: a session, personal token or OAuth token. `{ mcp: true }`: a personal or OAuth token only (what a script or agent sends as `Authorization: Bearer njt:...`). `{ session: true }`: a logged-in admin only. `can: [resource, action]` is added on top of any of them and honours the token's scopes.
- The handler gets `principal` (kind, permissions, token) and `user` (the user, plus `tokenId`). `401` for no or a wrong kind of token, `403` when `can` fails.

## Configuration (`config.ts`, project root)

There's no `.env` schema owned by njin anymore — `config.ts` is the single source of truth, and reading from `process.env` inside it is your own choice:

```ts
// config.ts
import { defineConfig } from "@njinlabs/njin/config";
import bunFilesystemAdapter from "@njinlabs/njin/adapters/bun_filesystem";

export default defineConfig({
  port: Number(process.env.PORT ?? 3000),
  db: {
    path: process.env.DB_PATH ?? "rocksdb://data",
    namespace: process.env.DB_NAMESPACE ?? "general",
    database: process.env.DB_DATABASE ?? "general",
    // Only needed for a remote db.path (ws://, wss://, http://, https://) — root/system
    // auth or a bearer token; embedded engines (rocksdb/mem/surrealkv) never need this.
    auth: process.env.DB_TOKEN
      ? process.env.DB_TOKEN
      : process.env.DB_USERNAME && process.env.DB_PASSWORD
        ? { username: process.env.DB_USERNAME, password: process.env.DB_PASSWORD }
        : undefined,
  },
  img: {
    hosts: ["example.com", "cdn.mysite.com"],
  },
  adapters: {
    file: bunFilesystemAdapter({ dir: "./uploads" }), // default if `adapters.file` is omitted entirely
  },
  models: [() => import("./src/models/post")],
  vars: [() => import("./src/vars/general")],
  helpers: [() => import("./src/helpers/format_date")],
  events: [() => import("./src/events/listeners/send_receipt")],
  routes: [() => import("./src/routes/webhook")],
  plugins: [], // see "Plugins" above
});
```

For S3 (or R2/Spaces/MinIO), use `s3Adapter` from `"@njinlabs/njin/adapters/s3"` instead — it requires `bucket` and accepts `region`, `accessKeyId`, `secretAccessKey`, `endpoint`, `publicUrl`.

---

## Testing

`@njinlabs/njin/testing` boots your real app (every module, plus your models, hooks, events, routes and vars) on an in-memory SQLite database and lets a test call it without opening a port:

```ts
import { afterAll, expect, it } from "bun:test";
import { createTestApp } from "@njinlabs/njin/testing";
import config from "../config";
import post from "../src/models/post";

const app = await createTestApp(config);
afterAll(() => app.close());

it("lists posts for a signed-in user", async () => {
  await app.seed(post, { title: "Hello" });
  const res = await app.get("/api/post", { as: await app.createUser() });
  expect(res.status).toBe(200);
});
```

- `app.get/post/put/patch/delete(path, { body, query, headers, as })`: `as` is a user (a session token is minted for it) or a bearer token; a body is sent as JSON.
- `app.seed(model, data)` creates a record through the model, so validation and hooks run as in production. `app.createUser()` makes a user; `app.tokenFor(user)` gives its token.
- `app.createUser()` is in the Full access group unless you say otherwise: `createUser({ groups: [] })` can do nothing, and `const g = await app.createGroup({ name: "Editors", grants: ["post:*:own"] })` then `createUser({ groups: [g.id] })` tries a real permission.
- `app.reset()` empties every table between tests; `app.db` is the adapter, for assertions HTTP can't express.
- Pass `adapters: { db }` in the config to test on another database. The logger is silenced and no Vite dev server starts.
- njin's modules are process-wide singletons: run the suite with `bun test --isolate` so each test file gets its own app.

## Check your work

Commands that let you plan, build and verify without guessing. Run them from the project root; each takes `--json`.

```bash
bunx njin docs [topic]      # this reference, a section at a time (no topic: the list)
bunx njin inspect           # what the project holds: models and their fields, vars, pages, routes
bunx njin make:model post   # also: vars, helper, event, route, page, layout, component
bunx njin check             # config, every registered file, models, templates, boot, tsc, biome
bunx njin render /about --summary   # a page as a browser gets it: status, title, h1, links, alt text
bunx njin request GET /api/post --as admin --seed rows.json
bunx njin seed post --data '[{"title": "Hello"}]'
```

- Start with `inspect` to see what exists, and `docs <topic>` before using an API you are not sure of.
- `make:*` writes the file **and registers it in `config.ts`**. A file under `src/models`, `src/vars` or `src/helpers` that `config.ts` does not import does nothing; `check` reports it as `unregistered`.
- `check` exits 1 on any problem and names the file and line. Run it after every change and fix what it names before going on. It boots the app on a throwaway in-memory database, so it never touches your data.
- `render` and `request` also run on an in-memory database, empty unless you pass `--seed rows.json` (`{ "post": [{ ... }] }`, each row validated by the model like an API request). `request --as admin` signs in as a user with full access. Add `--live` to use the project's own database instead (then pass `--token` rather than `--as`). Both exit 1 on a status of 400 or more.
- `seed` writes to the project's own database through the model: it validates each row, then runs hooks and unique checks.
- In Git Bash on Windows a leading `/` in an argument is rewritten to a path; set `MSYS_NO_PATHCONV=1`, or use PowerShell.
- A change is done when `check` is clean, the pages it touches `render` with the content you expect, and a test covers the behaviour (see Testing).

---

## Commands

```bash
bunx njin dev      # dev server + Vite HMR + restart on server changes (single command)
bunx njin build    # build for production -> ./out (public/, _admin/, views/, compiled server)
bunx njin start    # production, run from source (no compile)
bunx njin update   # update @njinlabs/njin and the admin panel (--admin: panel only)
```

`njin dev` runs under `bun --hot`: a change to `config.ts`, a model, route, hook, helper, event or any other module is a **hot reload**, in the same process. The app is built again from the new code in about half a second while the HTTP socket, the database connection and the Vite dev server stay up, so a browser never meets a closed port and the previous version keeps answering until the new one is ready. Scripts, styles and plugin admin code hot-update through Vite; a template change reloads the page; adding or removing a page in `src/views/pages` is a reload too. Module-level state of your own code (a cache in a variable, say) starts over on each reload, and in-memory state of njin (rate limits, the static page cache) too. A reload that fails (a syntax error, a throwing model file) prints why and leaves the previous version running; the next save is another try. A change to `.env*` starts the process again, because a process reads its environment only when it starts. `--no-watch` runs once, with no reload.

From another device on the network (a phone), open the `Network` address the banner prints: the Vite assets are loaded from that same address, so nothing is hardcoded to `localhost`. A busy port is not taken over silently: with no `port` in `config.ts` the next free one is used (Vite does the same); with one set, `njin dev` stops and says so.

Wire these as `package.json` scripts (`"dev": "njin dev"`, etc.) to run them via `bun run dev` instead.
