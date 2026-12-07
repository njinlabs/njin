# Image optimization

Endpoint `GET /img` converts any image to WebP on-the-fly. Output is cached by the browser via `Cache-Control: immutable`.

| Param | Required | Default  | Description      |
| ----- | -------- | -------- | ---------------- |
| `url` | ✓        | —        | Source image URL |
| `w`   |          | original | Width in px      |
| `h`   |          | original | Height in px     |
| `q`   |          | `80`     | Quality 1–100    |

Resize preserves aspect ratio (`fit: inside`) and never upscales.

**Allowed sources:**

- Relative paths (`/api/file/...`) — always allowed
- Same hostname as the request — always allowed (works in dev and production automatically)
- `localhost` / `127.0.0.1`, and this machine's own network addresses — allowed outside production (covers the Vite dev server, also when a page is opened from a phone)
- Other external hosts — must be listed in `config.ts`'s `img.hosts`

Use `imgOptimize()` in templates:

```edge
{{-- Resize only --}}
<img src="{{ imgOptimize(item.thumbnail.url, { w: 800 }) }}" />

{{-- Resize + quality --}}
<img src="{{ imgOptimize(item.thumbnail.url, { w: 800, q: 85 }) }}" />

{{-- OG image with fixed dimensions --}}
<meta property="og:image" content="{{ imgOptimize(item.thumbnail.url, { w: 1200, h: 630 }) }}" />

{{-- WebP-only, no resize --}}
<img src="{{ imgOptimize(item.thumbnail.url) }}" />
```
