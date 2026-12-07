---
name: tailwind
description: Tailwind CSS v4 in this project: the v4 syntax that differs from v3, theme tokens in app.css, how to keep classes maintainable, typography for richtext, dark mode. Use whenever you write or change styling.
---

# Tailwind v4

Docs: https://tailwindcss.com/docs. The project loads Tailwind through `@tailwindcss/vite` and `src/client/app.css`:

```css
@import "tailwindcss";
@source "../views/**/*.edge";
```

There is no `tailwind.config.js`. Configuration is CSS.

## v4 is not v3: what models get wrong

| v3 (wrong here) | v4 |
| --- | --- |
| `@tailwind base; @tailwind components;` | `@import "tailwindcss";` |
| `tailwind.config.js` `theme.extend` | `@theme { ... }` in `app.css` |
| `shadow-sm` / `shadow` | `shadow-xs` / `shadow-sm` |
| `rounded-sm` / `rounded` | `rounded-xs` / `rounded-sm` |
| `blur-sm` / `blur` | `blur-xs` / `blur-sm` |
| `outline-none` (to hide the focus ring) | `outline-hidden` |
| `ring` (3px blue) | `ring-3` and give a color: `ring-3 ring-brand-500` |
| `bg-gradient-to-r` | `bg-linear-to-r` |
| `bg-opacity-50`, `text-opacity-*` | `bg-black/50`, `text-white/70` |
| `flex-shrink-0` / `flex-grow` | `shrink-0` / `grow` |
| `border` is gray-200 | `border` is currentColor: write `border border-slate-200` |
| `!font-bold` | `font-bold!` |
| buttons show a pointer | buttons keep the default cursor: add `cursor-pointer` |
| `@layer components { .btn { @apply ... } }` for everything | an Edge component (below) |

## Theme tokens: decide them once

```css
@import "tailwindcss";
@source "../views/**/*.edge";

@theme {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
  --color-brand-50: oklch(0.97 0.02 250);
  --color-brand-500: oklch(0.62 0.19 255);
  --color-brand-600: oklch(0.55 0.2 255);
  --color-brand-700: oklch(0.48 0.18 255);
  --radius-card: 0.75rem;
}
```

`--color-brand-600` gives `bg-brand-600`, `text-brand-600`, `border-brand-600`. `--font-sans` sets the default font. Use the tokens, not one-off hex values (`bg-[#3b82f6]`). Pick one brand color, one neutral scale (`slate`, `zinc` or `stone`), one radius, one or two fonts, and keep to them.

## Writing classes

- **Mobile first.** Unprefixed classes are for the smallest screen; `sm:` `md:` `lg:` `xl:` add on top. `grid gap-6 sm:grid-cols-2 lg:grid-cols-3`.
- **Full class names only.** Tailwind finds classes by scanning text. `bg-${color}-500` is never generated. Write whole strings and choose between them:
  `{{ variant === 'primary' ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-slate-100 text-slate-900 hover:bg-slate-200' }}`
- **Repetition becomes an Edge component, not CSS.** A button, card, section heading or badge used in more than one place is `src/views/components/button.edge` (see the `edgejs` skill). Do not build a stylesheet of `.btn` and `.card` with `@apply`.
- **`@apply` and `@layer`** only for HTML you do not control: richtext output, third-party widgets.
- **Richtext (`{{{ post.body }}}`)** has no classes, so style it with typography: `bun add @tailwindcss/typography`, add `@plugin "@tailwindcss/typography";` to `app.css`, and wrap the output in `<div class="prose prose-slate max-w-none">`.
- **State variants:** `hover:` `focus-visible:` `active:` `disabled:` `aria-expanded:` `data-[state=open]:` `group-hover:` `peer-checked:` `md:hover:`. Style the focus state of every interactive element.
- **Spacing:** `gap-*` for flex and grid, `space-y-*` for stacked blocks; avoid margins on children. Use `size-10` for equal width and height.
- **Arbitrary values** (`w-[37px]`) are a sign a token is missing; use them rarely.
- **Class order:** layout, box (size, padding, border), typography, color, effects, state, responsive. Keep one order everywhere.
- **Dark mode:** `dark:` follows the OS by default. For a toggle that adds `class="dark"` to `<html>`: `@custom-variant dark (&:where(.dark, .dark *));` in `app.css`. Add it only if asked.
- **Animation:** `transition duration-200`; wrap motion in `motion-safe:` or add `motion-reduce:transition-none`.

## Extending

`@utility`, `@custom-variant`, `@plugin` and `@source` are the v4 directives. To add a utility: `@utility container-prose { max-width: 65ch; margin-inline: auto; }`. More packages: `bun add`, then import in `app.css` (CSS) or `main.ts` (JS).

## Check

`bunx njin dev` and look at the page at a phone width and a desktop width. Tailwind only emits classes it finds in `.edge` and `.ts` files under the `@source` paths; if a class does nothing, check it is written out in full and the file is in a scanned folder.
