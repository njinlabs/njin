---
name: njin-model
description: Design and add a model or a settings (vars) group in this njin project. Use when the task needs new data: records of a kind, or site-wide settings such as the site name, footer or SEO defaults.
---

# Models and vars

**Model or vars?** Many records of one kind (articles, products, team members, FAQs) is a model. One set of values for the whole site (site name, tagline, footer, contact details, feature switches) is a vars group.

## Decide before you write

- **Languages.** If the site is in more than one language, set `i18n` in `config.ts` and give the model `i18n: true` with `localized: true` on each field that differs per language, **when the model is created**. There is no migration for a model that already has data.
- **Draft and publish.** `draftable: true` for content someone reviews before it goes live. Public pages then read `model.published.read(...)`, not `model.read(...)`.
- **Identity.** A record shown at its own address needs a `slug` with `unique: true`.
- **Relations.** `relation()` for one, `relationMany()` for several, `file()` / `multiFile()` for uploads. The target model must be registered in `config.ts`; `check` says when it is not.
- **Search.** `searchFields` lists the fields the admin search looks in.
- Every field of a vars group needs a `.default(...)`.

## Do it

```bash
bunx njin make:model article --draftable   # or --i18n; also: make:vars site
bunx njin docs models                      # every data type and its options
```

`make:*` writes the file and registers it in `config.ts`. Edit the generated file: the starter has only a `title` field.

Then:

1. `bunx njin check`. Fix every line it prints before going on.
2. `bunx njin inspect` and read your model back: the field names, which are required, where the relations point.
3. Try the API: `bunx njin request POST /api/article --as admin --body '{...}'`, then `GET`. A missing or wrong field comes back as a named validation error.
4. Add a test (see `njin-verify`).

Do not hand-write the REST endpoints or the admin form: both come from the model. Never name a field `createdBy`; it is reserved.
