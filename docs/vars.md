# Vars — user-editable settings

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

## Languages and drafts (optional, per group)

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
