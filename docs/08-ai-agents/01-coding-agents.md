---
title: Building with a coding agent
description: Let an AI coding agent add models and pages to your njin project, and check its own work.
---

# Building with a coding agent

njin is designed so that a coding agent such as Claude Code, Codex or Cursor can build on it without reading the framework's source. Every new project comes with a guide for the agent, a few skills, and commands the agent uses to look at the project and check what it built.

## AGENTS.md

`AGENTS.md` is the one entry point, and the same file for every agent. It says what the project is, where an agent may work, which commands to run, how to work (plan, build, check), and which guide to read for which need. `CLAUDE.md` is a copy of it, because Claude Code reads that name; if you edit one, edit the other.

The framework itself lives in `node_modules/@njinlabs/njin`. There is no framework source in the project to read or change, and `AGENTS.md` says so. That is why the agent is told to work only in your project's own folders:

- `config.ts`, to register models, vars, helpers, events, routes and plugins
- `src/models/`, `src/vars/`, `src/helpers/` and `src/events/`
- `src/views/pages/`, `src/views/layouts/` and `src/views/components/`
- `src/client/`
- `tests/`

Because the boundary is clear, a change stays small and easy to review.

## Skills

The skills are in `.agents/skills/`, and `njin create` copies them to `.claude/skills/`, where Claude Code looks for them. An agent loads one when the task needs it:

| Skill | What it covers |
| --- | --- |
| `njin-plan` | Before building: read what exists, ask what only you can decide, write a plan with a check that can fail for every step |
| `njin` | The model, register, page loop; what to decide before data exists; the mistakes that recur |
| `edgejs` | Writing `.edge` templates. Edge is not Blade, Twig or Handlebars |
| `tailwind` | Tailwind CSS v4 against v3, how classes are found, configuring in CSS |

## The loop: plan, build, check

The agent works in three steps.

1. **Plan.** `bunx njin inspect` shows what the project holds, and `bun run check` shows whether it is clean. The agent reads the docs for what it will use (`bunx njin docs`, or [njin.run/llms.txt](https://njin.run/llms.txt)), asks you about anything it would otherwise invent, and writes a plan with a check for every step.
2. **Build.** `bunx njin make:model post` and its siblings write a file and register it in `config.ts`, which is the step that is easiest to forget.
3. **Check.** `bun run check` runs `njin check` and the tests. `njin render` and `njin request` show what a page and an endpoint really return, and for anything visible the agent opens the running site in a browser.

A task is done when `bun run check` passes, the pages that changed render what you expect, and a test covers the behaviour. These commands are described in [The njin command](/docs/operations/command-line).

To run the same check before every commit, for an agent or for you:

```bash
git config core.hooksPath .githooks
```

## Seeing the page in a browser

An agent should use the best browser tool it has: the Claude in Chrome extension, a Playwright or Chrome DevTools server, or the browser of its IDE. With one of those it can open the running site (`bun run dev`) at a phone width and a desktop width, open a menu, fill in a form, change the language and read the console, which is the closest to what a visitor does.

An agent without such a tool has `njin browse` as the fallback. `bunx njin browse /about` opens the running site (start it with `bun run dev`) in the Chrome, Chromium, Edge or Brave already on the machine, at a phone width and a desktop width, and reports what only a browser finds: script errors, failed requests, a layout that scrolls sideways, images that did not load, Alpine that did not start. It is built on Bun's own `Bun.WebView`, so there is nothing to install (on Windows the Edge that comes with the system is enough), and it works with any agent. `--shot <folder>` also saves a screenshot per page.

It does not click through the page: that is what the agent's own browser tool is for.

## What to ask for

Ask for outcomes in the language of your site. For example:

- "Add a `post` model with a title, a slug, a body and a cover image, and a blog page that lists published posts."
- "Make the site name and footer text editable in the admin panel."
- "Add an English version of the About page. We write in Indonesian and English."
- "Send an email when a contact form entry is created."
- "Only let editors change the posts they created."

An agent that has read the guides knows how to turn each of these into a model, a vars group, a page, a hook or an access group.

## Tips

- **Decide on languages before the data exists.** Converting a model that already has records to i18n is not supported. See [Languages](/docs/models/languages).
- **Have the agent write tests.** `makeTestApp()` lets a test call your real app without opening a port. See [Testing](/docs/operations/testing).
- **Review what it writes.** Look at models and access groups in particular. They decide who can read and change your content.
- **Let it manage content separately.** A coding agent edits code. To let an agent add and edit content on a running site, connect it over MCP. See [Managing content over MCP](/docs/ai-agents/mcp).

## Keeping the guides current

`AGENTS.md`, `CLAUDE.md` and the skills are copied into your project from the project template when you create it, and `bunx njin update` brings them up to the new version:

- In `AGENTS.md` and `CLAUDE.md`, only the block between `<!-- njin:start -->` and `<!-- njin:end -->` is rewritten. Keep your own notes outside it.
- A guide without those markers is replaced only if you never edited it. Otherwise it is left alone, and the command tells you. Put the two markers, each on its own line, around what updates may replace.
- njin's own skills (`njin`, `njin-plan`, `edgejs`, `tailwind`) are overwritten in `.agents/skills/` and `.claude/skills/`. Skills you add are not touched; do not edit njin's.

The docs the agent reads through `bunx njin docs` always match the installed version.

You can also edit the files. Add your own conventions, such as your naming rules or the languages of the site, and every agent that works on the project will follow them.
