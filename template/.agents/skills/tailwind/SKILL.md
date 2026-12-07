---
name: tailwind
description: Technical best practices for Tailwind CSS v4 in this project: v4 syntax that differs from v3, configuring in CSS, how Tailwind finds classes, reuse through components, variants, extending, tooling. Use whenever you write or change styling code. It says nothing about how a design should look.
---

# Tailwind v4: the technical side

Docs: https://tailwindcss.com/docs. How things should look (spacing, colors, type, layout) is the designer's decision; follow the design you are given. This skill is about writing the code correctly.

The project loads Tailwind through `@tailwindcss/vite` and `src/client/app.css`:

```css
@import "tailwindcss";
@source "../views/**/*.edge";
```

There is no `tailwind.config.js`. Configuration is CSS.

## v4 is not v3: what models get wrong

| v3 (wrong here) | v4 |
| --- | --- |
| `@tailwind base; @tailwind components; @tailwind utilities;` | `@import "tailwindcss";` |
| `tailwind.config.js`, `theme.extend` | `@theme { ... }` in `app.css` |
| `shadow-sm` / `shadow` | `shadow-xs` / `shadow-sm` |
| `rounded-sm` / `rounded` | `rounded-xs` / `rounded-sm` |
| `blur-sm` / `blur` (same for `backdrop-blur`, `drop-shadow`) | `blur-xs` / `blur-sm` |
| `outline-none` to hide the outline | `outline-hidden` (`outline-none` now really removes it) |
| `ring` (3px, blue) | `ring-3`, and set a color: `ring-3 ring-blue-500` |
| `bg-gradient-to-r` | `bg-linear-to-r` |
| `bg-opacity-50`, `text-opacity-*`, `border-opacity-*` | `bg-black/50`, `text-white/70` |
| `flex-shrink-0`, `flex-grow` | `shrink-0`, `grow` |
| `overflow-ellipsis` | `text-ellipsis` |
| `border` / `divide-*` default to gray-200 | default to `currentColor`: always give a color, `border border-gray-200` |
| `!font-bold` | `font-bold!` |
| buttons have `cursor: pointer` | buttons keep the browser default: add `cursor-pointer` yourself |
| `space-x-*` on children with margins you override | prefer `gap-*` on flex and grid |

## How Tailwind finds classes

Tailwind reads your source files as plain text and generates the classes it finds written out in full.

- **Never build a class name from pieces.** `bg-${color}-500`, `'text-' + size` and `col-span-${n}` are never generated. Write whole strings and choose between them:
  ```edge
  @let(variants = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700',
    ghost: 'bg-transparent text-blue-600 hover:bg-blue-50',
  })
  <button class="rounded-md px-4 py-2 {{ variants[variant] }}">...</button>
  ```
  In `.ts` files, the same: an object of complete class strings.
- **Where it looks.** Tailwind scans every file in the project as text, except files in `.gitignore`, `node_modules`, binaries, CSS and lock files (the template also lists `src/views/**/*.edge` with `@source`). To scan something it skips (a library in `node_modules` built with Tailwind, a gitignored folder), add `@source "../path"`; to skip a folder, `@source not "../path"`. Paths are relative to `app.css`.
- **A class that only exists in data** (stored in the database, or built at runtime) is not in any source file: force it with `@source inline("{hover:,}bg-red-{100,500,900}")`.
- If a class does nothing: is it written in full, and is the file under a scanned path? That is nearly always the cause.

## Configure in CSS

```css
@theme {
  --color-brand-500: oklch(0.62 0.19 255);   /* bg-brand-500, text-brand-500, ... */
  --font-display: "Fraunces Variable", serif; /* font-display */
  --breakpoint-3xl: 120rem;                   /* 3xl: variant */
  --spacing: 0.25rem;                         /* the base unit behind p-4, gap-6, ... */
  --animate-fade-in: fade-in 0.3s ease-out;
  @keyframes fade-in { from { opacity: 0 } to { opacity: 1 } }
}
```

- The variable's namespace decides what it generates: `--color-*`, `--font-*`, `--text-*`, `--radius-*`, `--shadow-*`, `--breakpoint-*`, `--ease-*`, `--animate-*`.
- Replace a whole default namespace by resetting it: `--color-*: initial;` before your own values.
- When a theme variable points at another variable, use `@theme inline { --font-sans: var(--font-inter); }`, so the utility uses the value instead of a reference that may not resolve.
- Use a theme value through its utility, or `var(--color-brand-500)` in your own CSS. Do not repeat the raw value (`bg-[#3b82f6]`) when a token exists.
- Fonts from npm: `bun add @fontsource-variable/inter`, `@import "@fontsource-variable/inter";` in `app.css`, `--font-sans: "Inter Variable", sans-serif;` in `@theme`.

## Reuse: components, not CSS classes

- Markup that repeats (a button, a card, a badge) becomes an Edge component in `src/views/components/` that holds the classes once (see the `edgejs` skill, `$props.merge({ class: [...] })` lets the caller add classes). That is the Tailwind-recommended way to avoid repetition.
- Do not recreate Bootstrap with `.btn { @apply ... }`. `@apply` and `@layer` are for HTML you do not control (richtext output, a third-party widget), and for base rules like `[x-cloak]`.
- Richtext (`{{{ post.body }}}`) has no classes: `bun add @tailwindcss/typography`, `@plugin "@tailwindcss/typography";` in `app.css`, and wrap it in `<div class="prose">`.
- A repeated chain of the same variants is a custom variant: `@custom-variant theme-dark (&:where([data-theme="dark"] *));`. A repeated custom rule is `@utility tab-4 { tab-size: 4; }` (then it works with `hover:` and `lg:`).

## Variants: use the one that fits

- State: `hover:` `focus:` `focus-visible:` `active:` `disabled:` `checked:` `required:` `invalid:`; stack them: `md:hover:`, `dark:focus:`.
- From attributes, so Alpine and ARIA drive styling without extra classes: `aria-expanded:`, `aria-selected:`, `data-[open]:`, `data-[state=active]:`.
- From relatives: `group` + `group-hover:` / `group-focus-within:`, `peer` + `peer-checked:` / `peer-invalid:`, `has-[:checked]:`, `in-*:` (like `group` without the marker), `not-*:`. Name them to nest: `group/card` and `group-hover/card:`.
- Container queries are built in: `@container` on the parent, `@sm:` `@md:` `@lg:` on children, for components that live in columns of different widths.
- Responsive is mobile-first: no prefix is the base, `sm:` `md:` `lg:` add on top (min-width). Do not write desktop first and override down.
- Arbitrary values `w-[37px]`, `grid-cols-[1fr_2fr]`, `[&>p]:mb-2` are fine when no token fits. If you write the same one repeatedly, make it a token or a `@utility`.
- Use `dark:` only when asked for dark mode. It follows the OS by default; for a toggle on `<html class="dark">`: `@custom-variant dark (&:where(.dark, .dark *));`.

## Do not fight the framework

- No inline `style="..."` for things a utility does. Inline style only for a value that is truly dynamic (a width from data), set through a CSS variable: `style="--w: {{ item.percent }}%"` with `w-(--w)`.
- `!important` (`p-4!`) only to beat third-party CSS.
- Do not add a second CSS framework or a global reset; Tailwind's preflight is already loaded.
- `size-*` for equal width and height, `inset-*` for top/right/bottom/left, `min-h-dvh` for full-height sections on mobile, `aspect-*` for ratios, `truncate` and `line-clamp-*` for clipping, `sr-only` for visually hidden text.
- Motion: `transition-*` with `duration-*`; add `motion-reduce:` variants for animation that could bother someone.

## Tooling

- The editor extension "Tailwind CSS IntelliSense" reads `app.css`; for Edge files add `"tailwindCSS.includeLanguages": { "edge": "html" }`.
- More packages: `bun add`, then import CSS in `app.css` (`@import "pkg/file.css";` or `@plugin "pkg";`) and JavaScript in `src/client/main.ts`.

## Check

`bunx njin dev`, then look at the page. Compile errors in `app.css` show in the Vite output. `bunx njin check` does not parse CSS.
