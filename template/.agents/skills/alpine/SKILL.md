---
name: alpine
description: Write interactive behaviour with Alpine.js and Vite in this project: JavaScript lives in src/client/*.ts, not inline in HTML. Use for menus, tabs, modals, sliders, forms, and for adding any npm frontend package.
---

# Alpine.js + Vite

Alpine v3 adds behaviour with attributes. Vite bundles `src/client/main.ts` and `src/client/app.css` (the two inputs in `vite.config.ts`); the layout loads them with `vite.asset()`.

## The rule

- One toggle or one value (`x-data="{ open: false }"`, `@click="open = !open"`): inline is fine.
- Anything with methods, more than a couple of properties, timers, `fetch`, or a library: write it in a `.ts` file and register it with `Alpine.data()`. Typed, reusable, no quote-escaping inside HTML attributes, easy to read, works under a strict CSP.
- Needs no state at all (accordion, hover menu, anchor jump)? Use HTML/CSS first: `<details>`, `:target`, `group-hover:`, `peer`.

## Layout of src/client

```
src/client/
  main.ts             # imports, registers, starts Alpine
  app.css             # Tailwind
  components/
    dropdown.ts       # one Alpine.data component per file
    carousel.ts
```

```ts
// src/client/components/dropdown.ts
import type { AlpineComponent } from "alpinejs";

export default (): AlpineComponent<{ open: boolean; toggle(): void; close(): void }> => ({
  open: false,
  toggle() {
    this.open = !this.open;
  },
  close() {
    this.open = false;
  },
});
```

```ts
// src/client/main.ts
import Alpine from "alpinejs";
import collapse from "@alpinejs/collapse";
import dropdown from "./components/dropdown";

declare global {
  interface Window {
    Alpine: typeof Alpine;
  }
}

Alpine.plugin(collapse);
Alpine.data("dropdown", dropdown);

window.Alpine = Alpine;
Alpine.start(); // always last: register everything before it
```

```edge
<div x-data="dropdown" @keydown.escape.window="close()" @click.outside="close()" class="relative">
  <button type="button" @click="toggle()" :aria-expanded="open" class="...">Menu</button>
  <div x-show="open" x-cloak x-transition class="absolute ...">
    ...
  </div>
</div>
```

Pass options as arguments: `Alpine.data("carousel", (interval = 5000) => ({...}))` and `x-data="carousel(4000)"`. Pass server data with a data attribute and read `this.$el.dataset` in `init()`, or serialise it: `x-data="gallery({{ JSON.stringify(images) }})"` (Edge escapes the quotes, the browser decodes them).

`init()` runs on start, `destroy()` on removal (clear timers and listeners there). Shared state across components: `Alpine.store("cart", {...})`, read as `$store.cart`.

Repeated attribute sets: `Alpine.bind("tooltip", () => ({ "@mouseenter"() {...}, ":class"() {...} }))` then `x-bind="tooltip"`.

## Avoid flashes

In `app.css`: `@layer base { [x-cloak] { display: none !important; } }` and put `x-cloak` on anything that starts hidden.

## npm packages: use them

Anything from npm works through Vite. Install with Bun, import in a `.ts` file.

```bash
bun add @alpinejs/collapse @alpinejs/intersect @alpinejs/focus @alpinejs/persist @alpinejs/mask
bun add swiper glightbox chart.js dayjs
```

Alpine plugins: `collapse` (smooth accordions), `intersect` (on scroll into view, lazy load, reveal), `focus` (`x-trap` for modals), `persist` (remember state in localStorage), `mask` (input masks), `anchor` (popovers), `sort`. A third-party library goes in a component, loaded only where it is used:

```ts
// src/client/components/gallery.ts
import "glightbox/dist/css/glightbox.css"; // Vite bundles imported CSS with main.ts

export default () => ({
  async init() {
    const { default: GLightbox } = await import("glightbox"); // the JS loads only where used
    GLightbox({ selector: ".glightbox" });
  },
});
```

Prefer a maintained package over hand-written code for carousels, lightboxes, charts, date pickers, maps, markdown. Fonts: `bun add @fontsource-variable/inter`, then `@import "@fontsource-variable/inter";` in `app.css`.

A new file imported from `main.ts` is bundled automatically. Only a separate entry point needs adding to `rollupOptions.input` in `vite.config.ts`.

## Not in the browser

A public page does not fetch its content from the REST API (it needs a login). Read it on the server in the template (`await post.published.read()`) and let Alpine handle only behaviour. If a form must post, use a `route()` file you wrote, see `bunx njin docs api-reference`.

## Accessibility of what you build

`type="button"` on non-submit buttons; `:aria-expanded` on toggles; close on `Escape`; `x-trap` in modals; `role` and labels on icon-only buttons; visible focus (`focus-visible:`). Honour `motion-reduce:` for animations.

## Check

`bunx njin check` (types the `.ts` files with tsc), then open the page with `bunx njin dev` and use it: render shows HTML, not behaviour.
