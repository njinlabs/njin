# EdgeJS templates

## Layout

```edge
{{-- src/views/layouts/main.edge --}}
<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{{ await $slots.title?.() ?? 'Site' }}}</title>
  {{{ await vite.asset('src/client/main.ts') }}}
</head>
<body class="bg-white text-slate-900 antialiased">
  {{{ await $slots.main() }}}
</body>
</html>
```

## Complete page templates — copy and adapt

```edge
{{-- src/views/pages/blog/index.edge — list page --}}
@component('layouts/main')
  @slot('title')
    Blog
  @end

  @slot('main')
    @let(page = Number(query.page || 1))
    @let(result = await article.read({
      filters: { status: { $eq: 'PUBLISH' } },
      sort: 'publishedAt',
      order: 'desc',
      limit: 12,
      page: page,
    }))

    <div class="max-w-6xl mx-auto px-6 py-16">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        @each(item in result.data)
          <a href="/blog/{{ item.id }}" class="group block">
            <h2 class="font-semibold group-hover:text-violet-600 transition-colors">{{ item.title }}</h2>
            <time class="text-sm text-slate-400">{{ item.publishedAt }}</time>
          </a>
        @end
      </div>

      {{-- Pagination --}}
      @if(result.meta.pageCount > 1)
        <div class="flex gap-2 mt-12">
          @each(p in Array.from({ length: result.meta.pageCount }, (_, i) => i + 1))
            <a href="?page={{ p }}" class="{{ p === result.meta.page ? 'bg-violet-600 text-white' : 'text-slate-600' }} px-3 py-1 rounded">{{ p }}</a>
          @end
        </div>
      @end
    </div>
  @end
@end
```

```edge
{{-- src/views/pages/blog/[slug].edge — detail page --}}
@component('layouts/main')
  @slot('title')
    {{ item.title }}
  @end

  @slot('main')
    @let(item = await article.show(params.slug))

    <article class="max-w-3xl mx-auto px-6 py-16">
      <h1 class="text-4xl font-bold mb-4">{{ item.title }}</h1>
      <time class="text-slate-400">{{ item.publishedAt }}</time>
      <div class="mt-8 prose">{{{ item.body }}}</div>
    </article>
  @end
@end
```

## Template globals (available in every template)

| Global                    | Type                     | Description                                                        |
| ------------------------- | ------------------------ | ------------------------------------------------------------------ |
| `params`                  | `Record<string, string>` | URL params — `params.slug`                                         |
| `query`                   | `Record<string, string>` | Query string — `query.page`                                        |
| `request.path`            | `string`                 | Current path — `/blog`                                             |
| `request.url`             | `string`                 | Full URL                                                           |
| `vite.asset(entry)`       | `string`                 | Inject Vite JS/CSS — `{{{ vite.asset('src/client/main.ts') }}}`    |
| `vite.static(path)`       | `string`                 | URL to file in `/static` — `vite.static('logo.png')`               |
| `imgOptimize(url, opts?)` | `string`                 | Optimized WebP URL — `imgOptimize(item.thumbnail.url, { w: 800 })` |
| `abort`                   | function                 | Throw HTTP error — `abort(404)`, `abort(404, 'Not found')`         |
| Each registered model     | async functions          | `post`, `category`, etc.                                           |

## Model methods in templates (all async, use await)

```edge
{{-- List with options --}}
@let(result = await post.read({ page: 1, limit: 10, sort: 'createdAt', order: 'desc' }))
{{-- result.data → array, result.meta → { total, page, limit, pageCount } --}}

{{-- Single record (auto-fetches relations) --}}
@let(item = await post.show(params.id))
@if(!item){{ abort(404) }}@end

{{-- With search --}}
@let(result = await post.read({ search: query.q }))
```

## read() options

```ts
post.read({
  page: 1, // default: 1
  limit: 20, // default: 20, max: 100
  sort: "title", // field name in schema, or "id" / "createdAt" / "updatedAt"
  order: "asc", // 'asc' | 'desc'
  search: "hello", // fuzzy search on searchFields
  populate: ["author", "thumbnail"], // relation fields to fetch
  populate: "none", // skip all relation fetching
  select: ["title", "slug"], // return only these fields ("id" is always included)
  select: ["title", "author.name"], // fields of a related record ("relation.field", one level; "id" always included)
  filters: {
    status: "PUBLISH", // shorthand equality
    status: { $eq: "PUBLISH" }, // explicit equality
    title: { $contains: "hello" }, // case-insensitive contains
    title: { $startsWith: "intro" }, // starts with
    price: { $gt: "100" }, // greater than
    price: { $gte: "100" }, // greater than or equal
    price: { $lt: "1000" }, // less than
    price: { $lte: "1000" }, // less than or equal
    status: { $ne: "DRAFT" }, // not equal
    tags: { $in: "javascript" }, // array contains value
  },
});
```

Over HTTP, `filters`/`populate` are query params using standard bracket notation (works out of the box with Axios, `qs`, jQuery, etc. — no JSON-encoding needed):

```
GET /api/post?filters[status]=PUBLISH
GET /api/post?filters[price][$gte]=100&filters[status][$ne]=DRAFT
GET /api/post?sort=createdAt&order=desc
GET /api/post?select=title,slug,createdAt
GET /api/post?select=title,author.name,tags.label
```

## EdgeJS syntax reference

```edge
{{-- Variable --}}
{{ variable }}          {{-- escaped --}}
{{{ rawHtml }}}         {{-- unescaped (safe HTML) --}}

{{-- Assign variable --}}
@let(name = 'value')
@let(result = await post.read({}))

{{-- Conditionals --}}
@if(condition)
@elseif(otherCondition)
@else
@end

{{-- Loop --}}
@each(item in array)
  {{ item.title }}
@end

{{-- Include --}}
@include('partials/header')

{{-- Component with slots --}}
@component('components/card', { title: item.title })
  @slot('body')
    content
  @end
@end

{{-- Active nav helper --}}
<a class="{{ request.path === '/about' ? 'active' : '' }}" href="/about">About</a>
```
