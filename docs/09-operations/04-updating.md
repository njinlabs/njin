---
title: Updating njin
description: Update the framework and the admin panel.
---

# Updating njin

A njin project has two parts that are updated together: the framework package `@njinlabs/njin`, and the admin panel in `_admin/`. The admin panel is a separate project with its own releases.

## Updating the framework and the admin panel

Run this inside your project:

```bash
bunx njin update
```

It does these things:

1. Checks npm for the latest release of `@njinlabs/njin`.
2. Writes the new version to your `package.json` as `^<version>`.
3. Runs `bun install`.
4. Downloads the newest admin panel into `_admin/`.

When your project is already on the latest version, it says so, and it still makes sure the admin panel is current. When your project is on a version newer than the latest stable one, for example a beta, it leaves the framework alone.

If `bun install` fails, `package.json` already points at the new version. Run `bun install` yourself to try again. If only the admin panel could not be downloaded, run `bunx njin update --admin`.

## Updating only the admin panel

```bash
bunx njin update --admin
```

This refreshes `_admin/` and leaves the framework as it is. The command works only for the panel, so you can run it whenever a new panel release is out.

## Beta releases

To follow a prerelease channel instead of the latest stable release:

```bash
bunx njin update --beta
bunx njin update --tag next
```

`--beta` is the same as `--tag beta`. A project that is already on a prerelease follows the matching channel for the admin panel too.

## After updating

1. **Restart the server.** njin reads its configuration at startup.
2. **Run your tests.** `bun run test` checks that your models, hooks and pages still work with the new version. See [Testing](/docs/operations/testing).
3. **Check the agent guides.** `bunx njin update` also brings `AGENTS.md`, `CLAUDE.md` and njin's skills up to the new version, and says which files it changed or left alone. See [Building with a coding agent](/docs/ai-agents/coding-agents#keeping-the-guides-current).

   If your project lists `@njinlabs/njin-admin` (for the admin side of a plugin), the update also moves it to the version of the admin panel it installed.

   Updating from 1.2 or older: that version's command does not know about these two steps yet, so run `bunx njin update` a second time.
4. **Rebuild before you deploy.** For a production build, run `bunx njin build` again. See [Building and deploying](/docs/operations/deploying).

## Upgrading from 1.x to 2.0

Read this before you run `bunx njin update` on a 1.x project.

- **SurrealDB is gone.** SQLite is now the default. The `db` option is removed, and a config that still has it stops the server with an error. Projects made with a 1.x template have it. njin has no tool to move the data: if your site's content is in SurrealDB, stay on 1.x by keeping `"@njinlabs/njin": "^1"` in `package.json`.
- **A new project, or one whose data you can drop:** remove the `db` block from `config.ts`, and the `DB_*` variables from your environment. Move the old `data/` folder away.
- **Already on PostgreSQL, MySQL or SQLite through `adapters.db`:** remove the `db` block if `config.ts` still has one.
- **Visitor country is no longer looked up by default.** Set [`adapters.geo`](/docs/operations/configuration#visitor-country) if you need it.
- **A `config.ts` that fails to load now stops the server.** Before, njin ran on its defaults.
- **Database and geo adapters no longer have a `build` hook.**

## Checking your version

The version njin is on is in your `package.json`, under `@njinlabs/njin`, and the server prints it on startup.
