---
name: njin-plugin
description: Decide whether something should be a njin plugin, and scaffold one. Use only when the task is a reusable feature that more than one project would install, or when the user asks for a plugin.
---

# Plugins

Most features belong in this project's own `src/models`, `src/vars`, `src/helpers`, `src/events` and `src/views`. Make a plugin only when the user asks for one, or the feature is meant to be installed in other projects.

```bash
bunx njin plugin:create reports      # a folder in src/plugins/reports
bunx njin create --plugin <dir>      # a package to publish instead
bunx njin docs plugins
```

`plugin:create` prints how to register the plugin in `config.ts`. A plugin can contribute models, vars, hooks, events, routes, helpers, MCP tools, permissions and an admin side; everything it adds is merged ahead of the project's own.

Check it as any other work: `bunx njin check`, then `njin-verify`.
