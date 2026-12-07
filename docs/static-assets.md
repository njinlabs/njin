# Static assets

Put files in `/static`. In dev they are served by Vite at their original URL. On `bun build` Vite copies them to `/public`.

Use `vite.static()` in templates — never hardcode paths or ports:

```edge
<img src="{{ vite.static('logo.svg') }}" />
<link rel="icon" type="image/svg+xml" href="{{ vite.static('favicon.svg') }}" />
```

A new project starts with the njin `favicon.svg` and `logo.svg` in `/static`; replace them with the site's own.
