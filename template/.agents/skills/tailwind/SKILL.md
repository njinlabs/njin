---
name: tailwind
description: Tailwind CSS v4 in this project, technically: v4 syntax that differs from v3, how classes are found, configuring in CSS, reuse through components. Use when you write or change styling code. It says nothing about how a design should look.
---

# Tailwind v4

Docs: https://tailwindcss.com/docs. Visual decisions belong to the designer. This is about writing the code correctly. Loaded by `@tailwindcss/vite` from `src/client/app.css`:

```css
@import "tailwindcss";
@source "../views/**/*.edge";
```

No `tailwind.config.js`: configuration is CSS.

## v4, not v3

| v3 (wrong here) | v4 |
| --- | --- |
| `@tailwind base; @tailwind components; @tailwind utilities;` | `@import "tailwindcss";` |
| `tailwind.config.js` `theme.extend` | `@theme { ... }` in `app.css` |
| `shadow-sm` / `shadow`, `rounded-sm` / `rounded`, `blur-sm` / `blur` | `shadow-xs` / `shadow-sm`, `rounded-xs` / `rounded-sm`, `blur-xs` / `blur-sm` |
| `outline-none` to hide the outline | `outline-hidden` |
| `ring` (3px blue) | `ring-3`, with a color: `ring-3 ring-blue-500` |
| `bg-gradient-to-r` | `bg-linear-to-r` |
| `bg-opacity-50`, `text-opacity-*` | `bg-black/50`, `text-white/70` |
| `flex-shrink-0`, `flex-grow` | `shrink-0`, `grow` |
| `border`, `divide-*` default to gray-200 | default to `currentColor`: `border border-gray-200` |
| `!font-bold` | `font-bold!` |
| buttons show a pointer | add `cursor-pointer` yourself |

## How classes are found

Tailwind reads source files as text and generates classes written out in full.

- Never build a class name from pieces: `bg-${color}-500` is never generated. Map to whole strings: `{ primary: 'bg-blue-600 text-white', ghost: 'bg-transparent' }[variant]`.
- It scans the whole project except `.gitignore`d files, `node_modules`, binaries, CSS and lock files. Something it skips: `@source "../path"`. Skip a folder: `@source not "../path"`. A class that exists only in data: `@source inline("{hover:,}bg-red-{100,500}")`.
- A class does nothing? Check it is written in full and the file is scanned.

## Configure in CSS

```css
@theme {
  --color-brand-500: oklch(0.62 0.19 255);  /* bg-brand-500, text-brand-500 */
  --font-sans: "Inter Variable", sans-serif;
  --breakpoint-3xl: 120rem;                  /* 3xl: variant */
}
```

The namespace decides what is generated (`--color-*`, `--font-*`, `--text-*`, `--radius-*`, `--shadow-*`, `--breakpoint-*`, `--animate-*`). Reset a default namespace with `--color-*: initial;`. A theme variable that points at another variable uses `@theme inline`. Fonts and other assets from npm: `bun add @fontsource-variable/inter`, then `@import` in `app.css`.

## Reuse: components, not CSS classes

Repeated markup becomes an Edge component holding the classes once (`edgejs` skill; `$props.merge({ class: [...] })` lets the caller add classes). Do not rebuild `.btn` with `@apply`; `@apply` and `@layer` are for HTML you do not control (richtext output, widgets) and base rules like `[x-cloak]`. Richtext has no classes: `bun add @tailwindcss/typography`, `@plugin "@tailwindcss/typography";`, `<div class="prose">`.

## Variants and extending

Mobile-first: no prefix is the base, `sm:` `md:` add on top. State from attributes so Alpine and ARIA drive styling: `aria-expanded:`, `data-[open]:`. Relatives: `group-hover:`, `peer-checked:`, `has-[:checked]:`, `in-*:`, `not-*:`. Container queries are built in: `@container` on the parent, `@md:` on children. Extend with `@utility`, `@custom-variant`, `@plugin`. Dark mode only when asked: `dark:` follows the OS; for a class toggle `@custom-variant dark (&:where(.dark, .dark *));`.

Do not use inline `style` for what a utility does (a truly dynamic value: `style="--w: {{ n }}%"` with `w-(--w)`). Do not add a second CSS framework or reset. More packages: `bun add`, then import CSS in `app.css` and JavaScript in `src/client/main.ts`.
