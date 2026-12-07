---
name: edgejs
description: Write correct EdgeJS (.edge) templates. Use whenever you create or edit a page, layout, component or partial. Edge is not Blade, Twig, Handlebars or Nunjucks; do not use their syntax.
---

# EdgeJS templates

Docs: https://edgejs.dev (source of the pages: github.com/edge-js/edgejs.dev, `content/docs`). njin's own cheatsheet: https://njin.run/docs/website/edge-syntax. Edge is plain JavaScript inside two things: `{{ }}` and `@tags`.

## Not these

| You might write | Write in Edge |
| --- | --- |
| `{% if x %}` / `{{#if x}}` / `@if (x): ... @endif` | `@if(x)` newline body newline `@end` |
| `@foreach($items as $item)` / `{% for %}` / `{{#each}}` | `@each(item in items)` |
| `{{ x \| upper }}` filters | `{{ x.toUpperCase() }}` |
| `{!! html !!}` / `{{ x \| safe }}` | `{{{ html }}}` |
| `@extends('layout')` / `@section` / `{% block %}` | `@component('layouts/main')` with `@slot('main')` |
| `@include('x', {a: 1})` with data | a component: `@component('components/x', { a: 1 })` |
| `{{ $x }}`, `$` before names | plain names: `{{ x }}` |

## Output

```edge
{{ title }}       {{-- escaped: use for everything --}}
{{{ body }}}      {{-- raw: only richtext fields, slots, trusted HTML --}}
{{-- a comment, not sent to the browser --}}
@{{ name }}       {{-- printed as {{ name }}, for client-side templates --}}
```

Any JavaScript expression works: `{{ item.price * 2 }}`, `{{ items.map((i) => i.name).join(', ') }}`, `{{ post.seo?.title ?? post.title }}`, `{{ (await getUser()).name }}`. A multi-line expression must open and close its braces on the lines shown:

```edge
{{
  items.map((i) => i.name).join(', ')
}}
```

## Variables, conditions, loops

```edge
@let(page = Number(query.page || 1))
@let(result = await post.published.read({ limit: 12, page: page }))

@if(result.data.length > 5)
  many
@elseif(result.data.length)
  some
@else
  none
@end

@unless(user.isActive)
  inactive
@end

@each((item, index) in result.data)
  {{ index + 1 }}. {{ item.title }}
@else
  Nothing here yet.
@end

@each((value, key) in someObject)   {{-- objects work too --}}
  {{ key }}: {{ value }}
@end
```

Every tag body goes on its own lines. `@if(!item){{ x }}@end` on one line does not parse. A tag starts at the start of a line (indent is fine); `@click="..."` inside an HTML attribute is not a tag and is safe.

`await` anything async (`post.read()`, `site.get()`).

## Components, slots, layouts

A component is a normal template in `src/views/components/`. Props are variables inside it.

```edge
{{-- src/views/components/card.edge --}}
@let(attrs = $props.merge({ class: ['rounded-xl border border-slate-200 bg-white p-6'] }).toAttrs())
<div {{ attrs }}>
  @if($slots.header)
    <header class="mb-4 font-semibold">{{{ await $slots.header() }}}</header>
  @end
  {{{ await $slots.main() }}}
</div>
```

```edge
@component('components/card', { class: 'shadow-xs' })
  @slot('header')
    Title
  @end
  Body text
@end

@!component('components/divider')     {{-- no slot content: use @! --}}
```

- `$slots.main` is everything not inside a named `@slot`. Render slots with `{{{ await $slots.name() }}}`. Test for an optional slot with `$slots.name`.
- `$props.toAttrs()` turns all props into HTML attributes; `.merge({ class: [...] })` adds defaults, `.only([...])`, `.except([...])`, `.has('x')`, `.get('x')`.
- A slot sees the page's variables, not the component's.
- A layout is a component. njin pages use `@component('layouts/main')` with slots `title` and `main` (see `src/views/layouts/main.edge`).
- `@include('partials/x')` repeats a template with the parent's variables and takes no props. `@includeIf(cond, 'partials/x')`. Use a component when you need props.

## Stacks (page-specific head or script tags from a component)

```edge
{{-- layout: <head> ... @stack('head') --}}
{{-- component: --}}
@pushOnceTo('head')
  <link rel="preload" href="..." />
@end
```

`@pushTo`, `@pushOnceTo`, `@pushToTop`, `@pushOnceToTop`. Do not use this for JavaScript logic: see the `alpine` skill.

## Available in every njin template

`request` (`request.path`, `request.url`), `params`, `query`, `abort(404)`, `vite.asset('src/client/main.ts')`, `vite.static('logo.svg')`, `imgOptimize(url, { w: 800 })`, every model and vars group by its prefix, every helper by name. `bunx njin docs edgejs-templates` lists them with the `read()` options.

```edge
@let(found = await post.published.read({ filters: { slug: { $eq: params.slug } }, limit: 1 }))
@let(item = found.data[0])
@if(!item)
  {{ abort(404) }}
@end
```

## Edge does not process CSS or JavaScript

Edge only produces HTML. Inline `<style>` and `<script>` are not built, typed or bundled. Put styling in Tailwind classes and `src/client/app.css`, and behaviour in `src/client/*.ts` (see `alpine`).

## Check

`bunx njin check` compiles every template and names the file and line of a syntax error. `bunx njin render /path --summary` shows what a page produced.
