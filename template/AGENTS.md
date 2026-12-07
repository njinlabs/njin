# njin project

This is an [njin](https://njin.run) project: one Zod model gives a REST API, an admin form, an MCP server for agents and server-rendered pages. Stack: Bun, Elysia, EdgeJS, Vite, Tailwind CSS v4, Alpine.js.

## Project layout

The framework lives in `node_modules/@njinlabs/njin`. There is no framework source here to read or change. To add a feature, only create or edit:

- `config.ts`: registers models, vars, helpers, events, routes and plugins, and sets the database, file adapter, port, languages.
- `src/models/`: data models. `src/vars/`: singleton settings groups (site name, SEO defaults, switches).
- `src/helpers/`: stateless functions exposed as template globals. `src/events/`: event definitions and listeners.
- `src/views/pages/`: pages, one file per route (`blog/[slug].edge` is `/blog/:slug`). `src/views/layouts/`, `src/views/components/`, `src/views/errors/`.
- `src/client/`: the frontend entry (`main.ts`, `app.css`). `tests/`: tests.
- `_admin/` is the admin panel, downloaded by `njin create` and refreshed by `njin update`. Do not edit it.

## Commands

- `bun run dev` starts the site (hot reload). `bun run test` runs the tests. `bunx njin build` / `start` for production.
- `bunx njin inspect` lists what the project holds: models and their fields, vars, pages, routes.
- `bunx njin docs [topic]` prints a guide for the installed version (no topic: the list). `--path` prints the folder.
- `bunx njin make:<kind> <name>` writes a file and registers it in `config.ts`. Kinds: model, vars, helper, event, route, page, layout, component.
- `bunx njin check` checks config, every registered file, models, templates, a boot, tsc and biome, and exits 1 with `file:line` on any problem.
- `bunx njin render <path> --summary` shows a page as a browser gets it. `bunx njin request GET /api/x --as admin` calls the API. `bunx njin seed <model> --data '<json>'` adds records. Add `--seed rows.json` to `render` and `request` to try them with content.

## Conventions

- Read the docs before you use a framework API: https://njin.run/llms.txt (index) and https://njin.run/llms-full.txt (everything), or `bunx njin docs <topic>` for the installed version. Do not guess njin APIs from other frameworks.
- A file under `src/models`, `src/vars` or `src/helpers` that `config.ts` does not import does nothing. Use `make:*`, or register it yourself. `check` reports the ones missed.
- Imports: model builders (`makeModel`, `text`, `relation`, ...) from `"@njinlabs/njin"`; `defineConfig` from `"@njinlabs/njin/config"`; file adapters from `"@njinlabs/njin/adapters/*"`; `logger()` from `"@njinlabs/njin/logger"`. Use `logger()`, not `console.*`, inside handlers, hooks and events, and call it inside functions.
- Check the files next to the one you are adding and match them. Keep it simple and explicit.
- Do not invent business facts (prices, addresses, claims) or content the user has not given you; ask.
- A change is done when `bunx njin check` is clean, the pages it touches `render` with the content you expect, and a test covers the behaviour. Say what you ran and what it showed; do not call it done with a failure you left.

## Skills

Load the one that fits the task from `.agents/skills/`:

- `njin`: how to build with njin (models, vars, pages, config), where the docs are, and how to verify.
- `edgejs`: how to write `.edge` templates correctly (Edge is not Blade, Twig or Handlebars).
- `alpine`: behaviour with Alpine.js and Vite: JavaScript in `src/client/*.ts`, npm packages with `bun add`.
- `tailwind`: Tailwind v4 in this project: what changed from v3, theme tokens, components instead of `@apply`.
- `ui-design`: page structure, spacing, type, color, buttons, images, responsive and accessibility basics.
