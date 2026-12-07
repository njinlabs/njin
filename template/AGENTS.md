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
3. **Check.** `bun run check` (runs `njin check` and the tests). Then the checks from the plan: `bunx njin render <path> --summary`, `bunx njin request GET /api/x --as admin`. Fix what they name and run them again.

A task is done when `bun run check` passes, the pages you touched render the content you expect, and a test covers the behaviour. Say what you ran and what it showed. Do not call it done with a failure you left. A git pre-commit hook runs the same check: `git config core.hooksPath .githooks`.

## Commands

- `bun run dev` starts the site (hot reload). `bun run check` checks and tests. `bunx njin build` / `start` for production.
- `bunx njin inspect` lists models and fields, vars, pages, routes. `bunx njin check` checks config, every registered file, models, templates, a boot, tsc and biome, and exits 1 with `file:line`.
- `bunx njin render <path> --summary` shows a page as a browser gets it. `bunx njin request GET /api/x --as admin` calls the API. `bunx njin seed <model> --data '<json>'` adds records. Add `--seed rows.json` to `render` and `request` to try them with content.
- `bunx njin docs [topic]` prints a guide for the installed version; `--path` prints the folder.

## What to read for what

Guides for the installed version: `bunx njin docs <topic>`. Everything, current: https://njin.run/llms.txt (index) and https://njin.run/llms-full.txt. Do not guess njin APIs from other frameworks.

| You need | Read |
| --- | --- |
| A model, field types, relations, files, draft/publish, languages, hooks | `docs models` |
| Site-wide settings | `docs vars` |
| Pages, layouts, components, template globals, `read()` | `docs file-based-routing`, `docs edgejs-templates` |
| A function usable in templates | `docs helpers` |
| Run code when something happens (events, model hooks) | `docs events` |
| A plugin (reusable models, routes, admin pages, permissions) | `docs plugins`, https://njin.run/docs/extending/plugins; scaffold with `bunx njin plugin:create <name>` |
| Your own endpoint (webhook, form post) | `docs access-control` (guarding), https://njin.run/docs/extending/custom-routes; `bunx njin make:route` |
| A tool for AI agents on the site's MCP server | https://njin.run/docs/extending/mcp-tools |
| Who may do what (groups, grants, tokens) | `docs access-control` |
| REST endpoints, filters, pagination, errors | `docs api-reference` |
| Static files, optimized images | `docs static-assets`, `docs image-optimization` |
| Cached pages | https://njin.run/docs/website/static-caching |
| `config.ts` options, database, files, languages | `docs configuration` |
| Tests | `docs testing` |
| Tailwind, Alpine, Vite | `docs frontend` |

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
