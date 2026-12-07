# Plugins

A plugin bundles models/vars/hooks/events/routes into one reusable, installable npm package — like a self-contained njin app that extends whatever project installs it.

```ts
// config.ts
import myPlugin from "my-plugin";

export default defineConfig({
  // The factory is called directly (not wrapped in another thunk), same as adapters.file:
  plugins: [myPlugin({ apiKey: process.env.MY_PLUGIN_KEY! })],
});
```

Everything a plugin contributes is merged in ahead of your own project's models/vars/hooks/events/routes — your project's own registrations always run after and can build on top of what the plugin sets up. Only reach for this when explicitly asked to build a reusable plugin — most feature requests belong in the project's own `src/models`, `src/vars`, `src/helpers`, `src/events` files instead.

A plugin can also have an admin side (`admin: [import.meta.resolve("./admin/index.tsx")]`, a file that default-exports `defineAdminPlugin(...)` from `@njinlabs/njin-admin/sdk`) and its own `permissions`; both are accepted by `defineConfig` too. `bunx njin plugin:create <name>` scaffolds one in the project (it prints how to register it in `config.ts`; it needs `@njinlabs/njin-admin` in `package.json`), and `bunx njin create --plugin <dir>` scaffolds a package to publish one from.
