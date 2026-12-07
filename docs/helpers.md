# Helpers — custom template functions

A plain, stateless function registered as an Edge global — no DB record, no auto-generated REST endpoint, just a function callable from any `.edge` template.

```ts
// src/helpers/format_date.ts
import { defineHelper } from "@njinlabs/njin";

export default defineHelper("formatDate", (date: string, format = "DD MMM YYYY") => {
  // ... format `date` and return a string
});
```

```ts
// config.ts
export default defineConfig({
  helpers: [() => import("./src/helpers/format_date")],
});
```

Use it directly in a template — no `await` needed for a synchronous `fn` (an `async` `fn` works too, called with `await` like any other async global):

```edge
<p>{{ formatDate(post.createdAt) }}</p>
```
