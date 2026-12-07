---
name: njin-verify
description: Verify work on this njin project before calling it done. Use at the end of every task, and whenever you are about to say something works.
---

# Verify

Done means every line below is true. Run them; do not reason about them.

1. **`bunx njin check` is clean.** It covers config, every registered file, models, templates, a boot on a throwaway database, tsc and biome. Fix what it names (kind, file, line) and run it again.
2. **Each page you touched renders what it should.** `bunx njin render <path> --summary` (with `--seed rows.json` for content). Check the status and that the title, h1 and text are the ones you meant. Also render a path that should 404.
3. **Each endpoint you touched answers right**, at its boundaries:
   - no credentials: `bunx njin request GET /api/x` is 401;
   - a signed-in user without the right (`createUser({ groups: [] })` in a test): 403;
   - invalid input: a 4xx whose message names the field;
   - the happy path: the status and body you expect, and the record it left behind.
4. **A test covers the behaviour** and passes: `bun run test`.

## A test

```ts
import { afterAll, expect, it } from "bun:test";
import { createTestApp } from "@njinlabs/njin/testing";
import config from "../config";
import post from "../src/models/post";

const app = await createTestApp(config);
afterAll(() => app.close());

it("shows a post on its page", async () => {
  await app.seed(post, { title: "Hello", slug: "hello" });
  const res = await app.get("/blog/hello");
  expect(res.status).toBe(200);
  expect(await res.text()).toContain("Hello");
});
```

`app.seed` goes through the model's `create`, which does **not** validate the data (the API does): give it valid data. Run with `bun run test` (`--isolate`), one app per test file. `bunx njin docs testing` has the rest.

## Reporting

Say what you ran and what it showed. If `check` or a test fails, say so with the output; do not call a task done with a failure you chose to leave, and name anything you could not check (how it looks in a browser, a database other than the test one).
