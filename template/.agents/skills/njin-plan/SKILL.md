---
name: njin-plan
description: Plan work on this njin project before changing anything. Use at the start of any task that adds or changes models, pages, settings, routes or behaviour: reads what exists, then writes a short plan with checks that can be run.
---

# Plan before you build

1. **See what exists.** Run `bunx njin inspect` (models and fields, vars, pages, routes). Do not guess from file names. Run `bunx njin check` too, so you know whether the project is clean before you touch it. If it is not, say so and do not mix your work with old problems.
2. **Read the part of the reference you will use.** `bunx njin docs <page>` (the map of needs to pages is in `AGENTS.md`). Read it before using an API you have not used in this session.
3. **Settle what the user must decide.** Ask, in one message, about anything you would otherwise invent: content and wording, which languages (i18n cannot be added to a model that already has data), whether a model needs draft/publish, who may do what. Do not make up business facts (prices, addresses, claims).
4. **Write the plan.** A numbered list in the order the project needs it: models and vars, then hooks and events, then routes, then pages, layouts and components, then client code and tests. For each step name the file and the command that creates it (`bunx njin make:model ...`).
5. **Write the checks first.** For every step, one check that can fail:
   - a page: `bunx njin render /path --summary` shows the title, the h1 and the text you expect;
   - an API: `bunx njin request GET /api/x --as admin --seed rows.json` answers with the status and body you expect;
   - something visible: open it in the best browser tool you have against `bun run dev` (`bunx njin browse /path` if you have none) and look for script errors, failed requests and sideways scrolling;
   - a rule: a test in `tests/` using `createTestApp`.
   A step without a check is not finished when you think it is.
6. **Keep to the allowed folders.** Only `config.ts`, `src/` and `tests/` are yours. Never edit `node_modules/` or `_admin/`.

Then build in plan order. When it is built, run `bun run check` and the checks from step 5, and report what they showed.
