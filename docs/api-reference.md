# API reference

All endpoints require `Authorization: Bearer <token>` header (a browser session may send the HttpOnly `njin_session` cookie that login sets instead; on it, requests that change data also need an `X-Requested-With` header), and the token's user must be allowed to do what they ask by their access groups (`403`; a record that is someone else's under an `own` grant is `404`) — see [Access control](#access-control).

```
GET    /img?url=&w=&h=&q=         → image/webp  (no auth required, browser-cached)

GET    /api/setup/status          → { needsSetup: bool }
POST   /api/setup                 → { data: { token, user } }   first-run only

POST   /api/auth/login            → { data: { token, user } }
GET    /api/auth/check-token      → { data: user }
DELETE /api/auth/logout
GET    /api/auth/permissions      → { data: [{ resource, scoped, actions: { read: "all" | "own" | "ref", ... } }] }   what the caller may do

GET    /api/token                 → { data: [...] }   your sessions, personal tokens and connected apps (session only)
POST   /api/token                 → { data: { ..., token } }   body: { name, scopes?: ["article:read", ...] } — the token is shown once
DELETE /api/token/:id

GET    /api/access_group          → { data: [...], meta: {...} }   (session only; same shape as /api/{prefix})
POST   /api/access_group          → { data: {...} }   body: { name, description?, grants: ["article:*:own", ...] } — 422 lists the invalid grants
GET    /api/access_group/:id      PUT /api/access_group/:id      DELETE /api/access_group/:id
                                     409 on a change that would leave nobody with full access
GET    /api/access/catalog        → { data: [{ resource, actions, scoped }] }   every resource and action a grant can name here

GET    /api/oauth/authorize       → what the admin's consent page shows; POST decides — { data: { redirect } } (session only; the page itself is the admin's, at /_admin/oauth/authorize)
GET    /api/oauth/consents        → { data: [...] }   apps the user connected over OAuth (session only)
PUT    /api/oauth/consents/:id    → body: { scopes } — narrow an app; DELETE disconnects it and its tokens

GET    /api/schema                → schema for the admin panel — only the models and vars the caller has access to

GET    /api/{prefix}              → { data: [...], meta: { total, page, limit, pageCount } }
POST   /api/{prefix}              → { data: {...} }
GET    /api/{prefix}/:id          → { data: {...} }   (relations auto-fetched)
                                     i18n models: ?locale=en for one language (flat), ?fallback=false; GET /api/{prefix}?locale=en likewise
DELETE /api/{prefix}/:id/locale/:locale → { data: {...} }   i18n models only; 409 for the last language
PUT    /api/{prefix}/:id          → { data: {...} }
DELETE /api/{prefix}/:id          → { data: {...} }
POST   /api/{prefix}/:id/publish   → { data: {...} }   draftable models only; also /unpublish and /discard
                                     (404 if the record is missing, 409 on /discard when it was never published)
                                     422 on validation error, 409 if a `unique: true` field collides

GET    /api/file                  → { data: [...], meta: {...} }   (search/page/limit/sort/order — no filters)
POST   /api/file                  → { data: { id, url, name, size, type } }   (multipart, field name "file")
DELETE /api/file/:id
GET    /uploads/*                 → uploaded file bytes (no auth — public URLs; only mounted when the configured file
                                     adapter has a `dir`, e.g. the default filesystem adapter. S3-backed adapters serve
                                     files from their own public URL instead.)

GET    /api/user                  → { data: [...], meta: {...} }   (same shape as /api/{prefix}, password always stripped)
POST   /api/user                  → { data: {...} }   body: { name, email, password, groups? } — password is hashed server-side; `groups` needs `access_group:update` too
                                     /api/user needs a session token and the `user` grants
GET    /api/user/:id              → { data: {...} | null }
PUT    /api/user/:id              → { data: {...} }
DELETE /api/user/:id              → { data: {...} }   400 if deleting your own account (setup is permanently locked after first user)

GET    /api/analytics/summary     → { data: { totalPageviews, uniqueVisitors } }
GET    /api/analytics/by-country  → { data: [{ country, count }] }
GET    /api/analytics/by-referrer → { data: [{ referrer, count }] }
GET    /api/analytics/by-page     → { data: [{ path, count }] }
GET    /api/analytics/timeseries  → { data: [{ date, count }] }
                                     query: from, to (full ISO datetime, required if filtering — date-only strings are rejected),
                                     path, interval ("day" | "hour", default "day")
                                     Pageviews are tracked automatically for every rendered .edge page — no setup needed.
                                     Visitor IP is never stored; only the resolved country + a daily-rotating hash for uniqueVisitors.
```
