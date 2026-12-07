---
name: njin-view
description: Build pages, layouts and components with EdgeJS in this njin project, and check what a page really renders. Use when the task is something a visitor sees.
---

# Pages, layouts, components

Files in `src/views/pages/` are routes: `about.edge` is `/about`, `blog/index.edge` is `/blog`, `blog/[slug].edge` is `/blog/:slug`. Layouts are in `src/views/layouts/`, reusable parts in `src/views/components/`.

```bash
bunx njin make:page blog/[slug]     # uses layouts/main when it exists
bunx njin make:layout docs
bunx njin make:component card
bunx njin docs templates            # syntax, globals, read() options
```

## Rules that matter

- Models and vars groups are template globals, called with `await`: `await article.read({ ... })`, `await site.get()`.
- A page for visitors reads what is live: for a draftable model `article.published.read(...)`, for vars `group.published.get(...)`. With i18n, pass `locale` (a model reads flat records of one language that way).
- `{{ }}` escapes, `{{{ }}}` does not. Use `{{{ }}}` only for a richtext field or a slot.
- A page that can have nothing to show (an empty list, a record that does not exist) must say so: use `abort(404)` for a missing record, and an explicit empty state for an empty list.
- Every page gets: one `h1`, a `title`, a meta description, `alt` on every image, and links that go somewhere.
- Styling is Tailwind and behaviour is Alpine (`src/client/`). `bunx njin docs frontend`.

## Check it

```bash
bunx njin check
bunx njin render /blog --summary --seed rows.json
```

`--summary` prints the status, title, description, h1/h2, links, images without `alt` and the start of the visible text. Look at them: a 200 with an empty body is not a working page. Without `--seed` the database is empty, which is the right test of an empty state; with it you see the page with content. `--html` prints the whole page.

`render` shows the HTML, not how it looks. For layout, responsiveness and Alpine behaviour, run `bunx njin dev` and look at it in a browser you control (a browser tool, if you have one), and say plainly when you have not.
