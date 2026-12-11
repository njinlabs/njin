<!-- njin:start (njin update rewrites this block; keep your own notes outside it) -->
# njin project

This is an [njin](https://njin.run) project: one Zod model gives a REST API, an admin form, an MCP server for agents and server-rendered pages. Stack: Bun, Elysia, EdgeJS, Vite, Tailwind CSS v4, Alpine.js.

## Project layout

The framework lives in `node_modules/@njinlabs/njin`. There is no framework source here to read or change. To add a feature, only create or edit:

- `config.ts`: registers models, vars, helpers, events, routes and plugins, and sets the database, file adapter, port, languages.
- `src/models/`: data models. `src/vars/`: singleton settings groups (site name, SEO defaults, switches).
- `src/helpers/`: stateless functions exposed as template globals. `src/events/`: event definitions and listeners.
- `src/views/pages/`: pages, one file per route (`blog/[slug].edge` is `/blog/:slug`). `src/views/layouts/`, `src/views/components/`, `src/views/errors/`.
- `src/client/`: frontend code (`main.ts`, `app.css`, `components/`). `tests/`: tests.
- `_admin/` is the admin panel, downloaded by `njin create` and refreshed by `njin update`. Do not edit it.

## How to work: plan, build, check

1. **Plan.** `bunx njin inspect` to see what exists, `bun run check` to see whether it is clean, then read the docs for what you will use (map below). Ask the user about anything you would otherwise invent. Write the plan with, for each step, one check that can fail. Load the `njin-plan` skill.
2. **Build.** `bunx njin make:<kind> <name>` writes a file and registers it in `config.ts`. Kinds: model, vars, helper, event, route, page, layout, component (`plugin:create <name>` for a plugin). Edit what it wrote.
3. **Check.** `bun run check` (runs `njin check` and the tests). Then the checks from the plan: `bunx njin render <path> --summary`, `bunx njin request GET /api/x --as admin`, and for anything visible, look at it in a browser (below). Fix what they name and run them again.

A task is done when `bun run check` passes, the pages you touched render the content you expect, and a test covers the behaviour. Say what you ran and what it showed. Do not call it done with a failure you left. A git pre-commit hook runs the same check: `git config core.hooksPath .githooks`.

## Looking at it in a browser

Use the best browser tool you have: the Claude in Chrome extension, a Playwright or Chrome DevTools server, the browser of your IDE. Start the site with `bun run dev`, open the page at a phone width and a desktop width, use what you built (open the menu, fill the form, change the language), and read the console. Only if you have no such tool, run `bunx njin browse <path>`.

## Commands

- `bun run dev` starts the site (hot reload). `bun run check` checks and tests. `bunx njin build` / `start` for production.
- `bunx njin inspect` lists models and fields, vars, pages, routes. `bunx njin check` checks config, every registered file, models, templates, a boot, tsc and biome, and exits 1 with `file:line`.
- `bunx njin render <path> --summary` shows a page as a browser gets it. `bunx njin request GET /api/x --as admin` calls the API. `bunx njin seed <model> --data '<json>'` adds records. Add `--seed rows.json` to `render` and `request` to try them with content.
- `bunx njin browse <path>` is the fallback when you have no browser tool of your own: it opens the running site (`bun run dev`) in the Chrome, Chromium, Edge or Brave on this machine and reports script errors, failed requests, sideways scrolling and broken images (`--shot <dir>` saves screenshots). It does not click.
- `bunx njin docs [page]` prints a documentation page for the installed version (`--search <words>`, `--path`).

## What to read for what

Docs for the installed version: `bunx njin docs <page>` (`bunx njin docs` lists every page, `bunx njin docs --search <words>` searches them). The same pages, current: https://njin.run/llms.txt (index) and https://njin.run/llms-full.txt. Do not guess njin APIs from other frameworks.

| You need | Read |
| --- | --- |
| A model, field types, validation, relations, files | `docs models/defining-a-model`, `docs models/field-types`, `docs models/relations` |
| Draft/publish, languages, hooks | `docs models/draft-and-publish`, `docs models/languages`, `docs models/hooks` |
| Site-wide settings | `docs vars/defining-vars`, `docs vars/using-vars` |
| Pages, layouts, components, template globals | `docs website/routing`, `docs website/layouts-and-pages`, `docs website/template-globals` |
| Loading records in a template (`read()`, `show()`) | `docs website/reading-data` |
| Edge syntax | `docs website/edge-syntax` |
| A function usable in templates | `docs extending/helpers` |
| Run code when something happens | `docs extending/events`, `docs models/hooks` |
| A plugin (reusable models, routes, admin pages, permissions) | `docs extending/plugins`; scaffold with `bunx njin plugin:create <name>` |
| Your own endpoint (webhook, form post) | `docs extending/custom-routes`, `docs access-control/your-own-code`; `bunx njin make:route` |
| A tool for AI agents on the site's MCP server | `docs extending/mcp-tools` |
| Who may do what (groups, grants, tokens) | `docs access-control/overview`, `docs access-control/grants` |
| REST endpoints, filters, pagination, errors | `docs rest-api/model-endpoints`, `docs rest-api/filtering-and-pagination`, `docs rest-api/errors` |
| Static files, optimized images | `docs website/static-assets`, `docs website/image-optimization` |
| Cached pages | `docs website/static-caching` |
| Tailwind, Alpine, Vite | `docs website/tailwind-and-alpine` |
| `config.ts`, database, files, languages | `docs operations/configuration` |
| Tests | `docs operations/testing` |
| Every `njin` command | `docs operations/command-line` |

## Conventions

- A file under `src/models`, `src/vars` or `src/helpers` that `config.ts` does not import does nothing. Use `make:*`, or register it yourself. `check` reports the ones missed.
- Imports: model builders (`makeModel`, `text`, `relation`, ...) from `"@njinlabs/njin"`; `defineConfig` from `"@njinlabs/njin/config"`; file adapters from `"@njinlabs/njin/adapters/*"`; `logger()` from `"@njinlabs/njin/logger"`. Use `logger()`, not `console.*`, inside handlers, hooks and events, and call it inside functions.
- Check the files next to the one you are adding and match them. Keep it simple and explicit.
- Frontend: behaviour is written in `src/client/*.ts`, not inline in templates. A single toggle can stay inline (`x-data="{ open: false }"`); anything with methods, timers, `fetch` or a library is an `Alpine.data("name", ...)` component in `src/client/components/`, registered in `main.ts` before `Alpine.start()`. Need a library? `bun add` it and import it in a `.ts` file (Alpine plugins such as `@alpinejs/collapse` too). A public page does not call the REST API from the browser (it needs a login): read on the server in the template.
- Do not invent business facts (prices, addresses, claims) or content the user has not given you; ask.

## Skills

Load the one that fits from `.agents/skills/`:

- `njin-plan`: before building. Read what exists, settle what the user must decide, write a plan with checks that can fail.
- `njin`: how to build with njin (the model, register, page loop; decisions before data exists; mistakes that recur).
- `edgejs`: `.edge` templates. Edge is not Blade, Twig or Handlebars.
- `tailwind`: Tailwind v4, technically: what changed from v3, how classes are found, `@theme`, components instead of `@apply`. Not how a design should look.
<!-- njin:end -->
