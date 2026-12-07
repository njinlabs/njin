# Commands

```bash
bunx njin dev      # dev server + Vite HMR + restart on server changes (single command)
bunx njin build    # build for production -> ./out (public/, _admin/, views/, compiled server)
bunx njin start    # production, run from source (no compile)
bunx njin update   # update @njinlabs/njin and the admin panel (--admin: panel only)
```

`njin dev` runs under `bun --hot`: a change to `config.ts`, a model, route, hook, helper, event or any other module is a **hot reload**, in the same process. The app is built again from the new code in about half a second while the HTTP socket, the database connection and the Vite dev server stay up, so a browser never meets a closed port and the previous version keeps answering until the new one is ready. Scripts, styles and plugin admin code hot-update through Vite; a template change reloads the page; adding or removing a page in `src/views/pages` is a reload too. Module-level state of your own code (a cache in a variable, say) starts over on each reload, and in-memory state of njin (rate limits, the static page cache) too. A reload that fails (a syntax error, a throwing model file) prints why and leaves the previous version running; the next save is another try. A change to `.env*` starts the process again, because a process reads its environment only when it starts. `--no-watch` runs once, with no reload.

From another device on the network (a phone), open the `Network` address the banner prints: the Vite assets are loaded from that same address, so nothing is hardcoded to `localhost`. A busy port is not taken over silently: with no `port` in `config.ts` the next free one is used (Vite does the same); with one set, `njin dev` stops and says so.

Wire these as `package.json` scripts (`"dev": "njin dev"`, etc.) to run them via `bun run dev` instead.

## Check your work

Commands that let you plan, build and verify without guessing. Run them from the project root; `check` and `inspect` take `--json`.

```bash
bun run check               # njin check and the tests, the one command that says whether it is done
bunx njin docs [topic]      # the guides for this version of njin (no topic: the list)
bunx njin inspect           # what the project holds: models and their fields, vars, pages, routes
bunx njin make:model post   # also: vars, helper, event, route, page, layout, component
bunx njin check             # config, every registered file, models, templates, boot, tsc, biome
bunx njin render /about --summary   # a page as a browser gets it: status, title, h1, links, alt text
bunx njin request GET /api/post --as admin --seed rows.json
bunx njin seed post --data '[{"title": "Hello"}]'
```

- Start with `inspect` to see what exists, and `docs <topic>` before using an API you are not sure of.
- `make:*` writes the file **and registers it in `config.ts`**. A file under `src/models`, `src/vars` or `src/helpers` that `config.ts` does not import does nothing; `check` reports it as `unregistered`.
- `check` exits 1 on any problem and names the file and line. Run it after every change and fix what it names before going on. It boots the app on a throwaway in-memory database, so it never touches your data.
- `render` and `request` also run on an in-memory database, empty unless you pass `--seed rows.json` (`{ "post": [{ ... }] }`, each row validated by the model like an API request). `request --as admin` signs in as a user with full access. Add `--live` to use the project's own database instead (then pass `--token` rather than `--as`). Both exit 1 on a status of 400 or more.
- `seed` writes to the project's own database through the model: it validates each row, then runs hooks and unique checks.
- In Git Bash on Windows a leading `/` in an argument is rewritten to a path; set `MSYS_NO_PATHCONV=1`, or use PowerShell.
- A change is done when `check` is clean, the pages it touches `render` with the content you expect, and a test covers the behaviour (see Testing).
