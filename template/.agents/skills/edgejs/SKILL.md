---
name: edgejs
description: Write correct EdgeJS (.edge) templates. Use whenever you create or edit a page, layout, component or partial. Edge is not Blade, Twig, Handlebars or Nunjucks; do not use their syntax.
---

# EdgeJS templates

Docs: https://edgejs.dev (pages as source: github.com/edge-js/edgejs.dev, `content/docs`). njin's cheatsheet: https://njin.run/docs/website/edge-syntax. Edge is plain JavaScript inside `{{ }}` and `@tags`.

## Not these

| You might write | Write in Edge |
| --- | --- |
| `{% if x %}`, `{{#if x}}`, `@if (x): ... @endif` | `@if(x)`, body on its own lines, `@end` |
| `@foreach($items as $item)`, `{% for %}`, `{{#each}}` | `@each(item in items)` |
| `{{ x \| upper }}` filters | `{{ x.toUpperCase() }}` |
| `{!! html !!}`, `{{ x \| safe }}` | `{{{ html }}}` |
| `@extends`, `@section`, `{% block %}` | `@component('layouts/main')` with `@slot('main')` |
| `@include('x', { a: 1 })` with data | `@component('components/x', { a: 1 })` |
| `$x` | `x` |

## Syntax

```edge
{{ title }}        {{-- escaped: for everything --}}
{{{ body }}}       {{-- raw: richtext fields, slots, trusted HTML only --}}
{{-- comment --}}
@{{ name }}        {{-- printed literally, for client-side templates --}}

@let(page = Number(query.page || 1))
@let(result = await post.published.read({ limit: 12, page: page }))

@if(a)  ...  @elseif(b)  ...  @else  ...  @end
@unless(a) ... @end

@each((item, index) in result.data)
  {{ index }}: {{ item.title }}
@else
  Nothing here yet.
@end
@each((value, key) in someObject) ... @end
```

- Anything in `{{ }}` is a JavaScript expression (`{{ x?.y ?? 'n/a' }}`, `{{ items.map((i) => i.name).join(', ') }}`). A multi-line expression opens and closes its braces on their own lines.
- A tag body goes on its own lines. `@if(!x){{ y }}@end` on one line does not parse. A tag starts at the start of a line; `@click="..."` inside an HTML attribute is not a tag and is safe.
- `await` anything async.

## Components, slots, layouts

```edge
{{-- src/views/components/card.edge: props are variables --}}
@let(attrs = $props.merge({ class: ['rounded border p-6'] }).toAttrs())
<div {{ attrs }}>
  @if($slots.header)
    <header>{{{ await $slots.header() }}}</header>
  @end
  {{{ await $slots.main() }}}
</div>
```

```edge
@component('components/card', { class: 'shadow-xs' })
  @slot('header')
    Title
  @end
  Body
@end

@!component('components/divider')    {{-- no slot content: @! --}}
```

- `$slots.main` is everything outside a named `@slot`; test an optional slot with `$slots.name`. A slot sees the page's variables, not the component's.
- `$props.toAttrs()`, `.merge({ class: [...] })`, `.only([...])`, `.except([...])`, `.get('x')`, `.has('x')`.
- A layout is a component: pages use `@component('layouts/main')` with slots `title` and `main` (see `src/views/layouts/main.edge`).
- `@include('partials/x')` repeats a template with the parent's variables and takes no props; `@includeIf(cond, 'partials/x')`. Need props: use a component.
- `@stack('head')` in a layout and `@pushOnceTo('head') ... @end` in a component add tags to the head once.

## In every njin template

`request` (`.path`, `.url`), `params`, `query`, `abort(404)`, `vite.asset('src/client/main.ts')`, `vite.static('logo.svg')`, `imgOptimize(url, { w: 800 })`, every model and vars group by prefix, every helper by name. `bunx njin docs website/template-globals` and `website/reading-data` have them with the `read()` options.

Edge only produces HTML. It does not build inline `<style>` or `<script>`: styling is Tailwind classes, behaviour is `src/client/*.ts`.

## Check

`bunx njin check` compiles every template and names the file and line of a syntax error. `bunx njin render /path --summary` shows what a page produced.
