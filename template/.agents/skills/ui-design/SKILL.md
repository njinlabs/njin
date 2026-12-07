---
name: ui-design
description: Basic UI and page design for company profiles, landing pages and content sites: structure, spacing, typography, color, buttons, cards, images, responsive layout, accessibility. Use when designing or restyling any page or component, before writing the markup.
---

# UI design basics

Tools here: Edge templates, Tailwind v4 (`tailwind` skill), Alpine (`alpine` skill). The goal is a page that is clear, consistent and readable, not decorated.

## 1. Decide the system before the first page

Put it in `@theme` in `app.css` and reuse it everywhere:

- one brand color (+ hover shade), one neutral scale, one radius, one or two fonts;
- text: `text-slate-900` for headings, `text-slate-600` for body, never lighter than `text-slate-500` on white (contrast 4.5:1 minimum for text);
- one container: `mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8`;
- one section spacing: `py-16 md:py-24`.

## 2. Page structure (semantic HTML)

```
<header> logo, <nav>, one primary action
<main>
  hero          one h1, one sentence, one primary button
  sections      each: one h2, content, optional action
  call to action closing section
<footer>        contact, links, legal
```

Exactly one `h1` per page. Headings go in order (h1, h2, h3), not by size. Use `<nav>`, `<main>`, `<section>`, `<footer>`, `<ul>`, `<button>` for actions, `<a>` for navigation. Put this in `layouts/main.edge` once.

## 3. Hierarchy: size, weight, color; not decoration

| Element | Classes |
| --- | --- |
| Hero heading | `text-4xl font-bold tracking-tight text-slate-900 md:text-6xl` |
| Section heading | `text-2xl font-semibold text-slate-900 md:text-4xl` |
| Eyebrow / label | `text-sm font-medium uppercase tracking-wide text-brand-600` |
| Body | `text-base leading-relaxed text-slate-600` (or `text-lg` for lead text) |
| Small / meta | `text-sm text-slate-500` |

Keep lines to 60–75 characters: `max-w-prose` or `max-w-2xl` on paragraphs. Center only short text (heading + one line); left-align everything longer.

## 4. Spacing

Use the scale (multiples of 4px), and be generous: whitespace is what makes a page look designed. Related things close (`gap-2`, `gap-4`), separate things far (`gap-8`, `gap-12`). Section padding `py-16 md:py-24`. A card holds `p-6`. If two sections look the same, the spacing between them is too small.

## 5. Recipes (make them Edge components when used twice)

```
Primary button   inline-flex items-center justify-center rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white
                 shadow-xs hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2
                 focus-visible:outline-brand-600 cursor-pointer
Secondary button same shape: bg-white text-slate-900 border border-slate-300 hover:bg-slate-50
Card             rounded-xl border border-slate-200 bg-white p-6 shadow-xs
Feature grid     grid gap-6 sm:grid-cols-2 lg:grid-cols-3
Split section    grid items-center gap-10 lg:grid-cols-2
Input            block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900
                 focus:border-brand-500 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30
```

One primary button per view. Everything else is secondary or a text link. Button text says what happens ("Request a quote"), not "Submit".

## 6. Color

Brand color for actions and a few accents only (~10% of the page). Neutrals for everything else. Color is never the only signal (errors also get text or an icon). Backgrounds alternate `bg-white` and `bg-slate-50` to separate sections instead of borders. Dark text on light backgrounds; check contrast on any colored background.

## 7. Images

- Real content images through `imgOptimize(url, { w: 800 })` (see `bunx njin docs image-optimization`); static ones through `vite.static()`.
- Always `alt` (describe it; `alt=""` for decorative), `width` and `height` or an aspect ratio (`aspect-video object-cover w-full`) so the layout does not jump, `loading="lazy"` below the fold, never on the hero image.
- Icons: `bun add lucide-static` or inline SVG; do not draw icons as text.
- Do not invent stock photos or logos. Use what the user provides or a plain placeholder block, and say so.

## 8. Responsive and touch

Design the phone first, then widen. Nav on mobile is a menu button with Alpine (`alpine` skill). Touch targets at least 44px (`py-3`, `min-h-11`). No horizontal scroll at 360px wide. Test at about 390px and 1280px.

## 9. Accessibility

Visible focus on every link, button and input (`focus-visible:`). Labels on every input (`<label for>`). Text contrast 4.5:1. `aria-label` on icon-only buttons. Do not remove outlines without replacing them. Respect `motion-reduce:`.

## 10. SEO basics for each page

A unique `<title>` and meta description, one `h1`, descriptive link text, `alt` on images, `lang` on `<html>`, `og:title`, `og:description`, `og:image`. In a layout, take them from slots or from the record (`item.seo?.metaTitle ?? item.title`).

## 11. Before you finish a page

- [ ] one `h1`, headings in order, landmarks present
- [ ] a primary action is obvious within the first screen
- [ ] spacing, colors, radius and fonts come from the system, no one-offs
- [ ] looks right at 390px and 1280px, nothing overflows
- [ ] all images have `alt` and a fixed ratio; keyboard focus is visible
- [ ] `bunx njin render /path --summary` shows the title, description, h1, no images without alt
