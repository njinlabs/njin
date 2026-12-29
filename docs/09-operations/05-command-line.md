---
title: The njin command
description: Every njin command, for running the site and for checking what you built.
---

# The njin command

`njin` is the command that comes with `@njinlabs/njin`. Run it with `bunx njin <command>` inside a project, or wire it into `package.json` scripts.

## Running and shipping

| Command | What it does |
| --- | --- |
| `njin create <dir>` | Scaffold a new project |
| `njin dev` | Run the site with hot reload and Vite |
| `njin build` | Build for production into `./out` |
| `njin start` | Run in production from source |
| `njin update` | Update the framework and the admin panel. See [Updating njin](/docs/operations/updating) |
| `njin plugin:create <name>` | Add a plugin in `src/plugins/<name>`. See [Plugins](/docs/extending/plugins) |

## Looking at and checking a project

These commands do not need the site to be running, except `browse`. They are what an AI agent uses to plan, build and verify, and they are as useful to you.

### njin inspect

Lists what the project holds: every model with its fields, which are required, where relations point, whether it is draftable or has languages; the vars groups; the pages and the routes. `--json` for machines.

### njin check

Checks the project without a request:

- `config.ts` and every file it registers load, and a file that fails is named with its line
- relations point at registered models, and no prefix is registered twice
- no model, vars group or helper takes the name of another template global
- files in `src/models`, `src/vars` and `src/helpers` that `config.ts` does not import are reported as `unregistered`
- every template compiles
- the whole app boots, on a throwaway in-memory database, so your data is not touched
- `tsc` and `biome` run when the project has them

It prints one line per problem, `kind file:line message`, and exits with code 1 when anything is wrong. `--json` for machines, `--no-tsc` and `--no-lint` to skip a step.

### njin make

```bash
bunx njin make:model post --draftable
bunx njin make:vars site
bunx njin make:page blog/[slug]
```

Writes a starter file and registers it in `config.ts`. The kinds are `model`, `vars`, `helper`, `event`, `route`, `page`, `layout` and `component`. A model also takes `--draftable` and `--i18n`. It never overwrites a file.

### njin render

```bash
bunx njin render /blog --summary
```

Renders one page as a browser would get it, without opening a port, on an empty in-memory database. `--summary` prints the status, title, description, headings, links, images without `alt` and the start of the visible text; `--html` and `--json` print more. `--seed rows.json` fills the database first, with `{ "post": [{ ... }] }`, each row checked by the model. `--live` uses the project's own database instead. The exit code is 1 for a status of 400 or more.

### njin request

```bash
bunx njin request GET /api/post --as admin --seed rows.json
bunx njin request POST /api/post --as admin --body '{"title": "Hello"}'
```

Calls the API in the same way. `--as admin` signs in as a user with full access (not with `--live`, where you pass `--token` instead). `--query k=v` and `--header k:v` can be repeated.

### njin seed

```bash
bunx njin seed post --data '[{"title": "Hello"}]'
bunx njin seed --file all.json
```

Creates records in the project's own database. Each row is checked by the model's schema first, then created through the model, so hooks and unique checks run.

### njin browse

A fallback for an agent that has no browser tool of its own. An agent that does, such as one with the Claude in Chrome extension or a Playwright server, should use that: it can click, fill in forms and see the page the way a visitor does. `njin browse` only loads the page and reports what it finds.

```bash
bunx njin browse / /about --shot shots
```

Opens the running site (start it with `bun run dev`, or pass `--url`) in a headless Chrome, Chromium, Edge or Brave that is already on the machine, at 390 and 1280 pixels wide (`--width 390,768,1280`). It uses Bun's built-in `Bun.WebView`, which is experimental and needs a recent Bun: if `njin browse` says it is missing, run `bun upgrade`. It reports script errors, console errors, failed requests, a page that scrolls sideways, images that did not load and Alpine that did not start, and warns about an empty title, a missing `h1`, `lang` or viewport tag and images without `alt`. `--shot <folder>` saves a screenshot of each page. Set `NJIN_BROWSER` to the executable if njin does not find your browser.

### njin docs

```bash
bunx njin docs                     # every page
bunx njin docs models/hooks        # one page (also: njin docs hooks)
bunx njin docs --search purge      # full text
```

Prints the documentation of the installed version, the same pages as this site.

## One command to check

Add a script, so that a person, an agent and a CI job all run the same thing:

```json
{
  "scripts": {
    "check": "njin check && bun test --isolate --pass-with-no-tests"
  }
}
```

New projects already have it. A git hook that runs it on every commit is in `.githooks/`: enable it with `git config core.hooksPath .githooks`.
