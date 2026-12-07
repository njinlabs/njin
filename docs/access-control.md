# Access control

Nobody can do anything just by having an account. A user is in any number of **access groups**; each group holds **grants**, and the user can do whatever their groups grant, added together (no "deny"). The first admin is put in the built-in **Full access** group (`*:*:all`).

A grant is `<resource>:<action>[:<scope>]`:

```
post:*:own          # every action on posts, only ones the user created
post:read:all       # read every post   (post:read means the same)
post:publish        # publish / unpublish — draftable models only
category:read       # read categories whole
vars.general:read   # a vars group: read | write (publishing counts as writing)
file:create:own     # resources: a model prefix, vars.<prefix>, file, user, access_group, analytics
*:*:all             # everything
```

- `own` means `createdBy` is the caller. Someone else's record is `404`. Records with no `createdBy` (seeded, or older) need `all`. Vars groups have no owner and only take `all`.
- Being allowed to read, create or update `post` also lets the user *pick* what it links to: for `category` they get a **reference** — each record's id and label (the relation's `labelKey`, else the first search field), nothing more — and `category` expanded inside a post is cut down the same way. Add `category:read` for the rest. This follows from your relations; there is nothing to configure.
- Groups are managed over `/api/access_group` (or the admin panel). A grant is validated against `/api/access/catalog`. Assigning a user to groups needs `access_group:update`, and nobody may be left without full access.
- Personal and OAuth tokens carry **scopes** (`<resource>:<action>`, `*` allowed) and can never do more than the user they belong to. Only a session token manages users, groups and tokens.
- Access is worked out on every request, so changing a group or removing a user is effective immediately, agents included.
- Code you write (hooks, helpers, templates, custom MCP tools) calls the model directly and is **not** checked: it is yours to guard. In a custom MCP tool, `handler(args, { can })` gives `can("post", "update")`.

## Protecting your own routes

The `auth` option is enforced on a route file's routes at runtime, but TypeScript only knows it (and types `principal`/`user` in the handler) once the file does `.use(authPlugin)`. Add it to every route file that uses `auth`.

```ts
import { authPlugin } from "@njinlabs/njin/auth";
import Elysia from "elysia";

export default new Elysia({ prefix: "/api/report" })
  .use(authPlugin)
  .get("/", ({ principal, user }) => ({ data: user }), {
    auth: { mcp: true, can: ["post", "read"] },
  });
```

- `auth: true`: a session, personal token or OAuth token. `{ mcp: true }`: a personal or OAuth token only (what a script or agent sends as `Authorization: Bearer njt:...`). `{ session: true }`: a logged-in admin only. `can: [resource, action]` is added on top of any of them and honours the token's scopes.
- The handler gets `principal` (kind, permissions, token) and `user` (the user, plus `tokenId`). `401` for no or a wrong kind of token, `403` when `can` fails.
