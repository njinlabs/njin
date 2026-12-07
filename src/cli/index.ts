#!/usr/bin/env bun
const [command] = process.argv.slice(2);

if (command?.startsWith("make:")) {
  await import("./make");
  process.exit(0);
}

switch (command) {
  case "create":
    // `njin create --plugin <dir>` scaffolds a package for a plugin, not a project.
    await import(
      process.argv.includes("--plugin") ? "./create-plugin-package" : "./create"
    );
    break;
  case "plugin:create":
    await import("./plugin-create");
    break;
  case "dev":
    await import("./dev");
    break;
  case "start":
    await import("./start");
    break;
  case "build":
    await import("./build");
    break;
  case "build:worker":
    await import("./build-worker");
    break;
  case "update":
    await import("./update");
    break;
  case "inspect":
    await import("./inspect");
    break;
  case "docs":
    await import("./docs");
    break;
  case "browse":
    await import("./browse");
    break;
  case "seed":
    await import("./seed");
    break;
  case "render":
    await import("./render");
    break;
  case "request":
    await import("./request");
    break;
  case "check":
    await import("./check");
    break;
  default:
    console.log(`Usage: njin <create|plugin:create|dev|build|build:worker|start|check|inspect|render|request|browse|seed|docs|update>

  create <dir>  Scaffold a new project (defaults to current directory)
                (--plugin scaffolds a package to publish a plugin from instead)
  plugin:create <name>
                Add a plugin to this project, in src/plugins/<name>
  dev           Run the dev server (Vite HMR + live reload)
  build         Build for production -> ./out (public/, _admin/, views/, server)
  build:worker  Build a headless worker for production -> ./out (public/, _admin/, views/, worker.js)
  start         Run from source in production mode (no compile)
  check         Check the project without a request: config, models, templates, tsc, biome
                (--json for machines, --no-tsc, --no-lint). Exit code 1 on any problem
  inspect       List what the project holds: models and fields, vars, pages, routes
                (--json for machines)
  render <path> Render one page as a browser would get it, no port (--seed file.json,
                --summary, --json, --live to use the project's database)
  request <METHOD> <path>
                Call the API in-process (--body, --query k=v, --as admin, --token, --seed, --live)
  browse </path>...
                Open the running site in the Chrome, Chromium, Edge or Brave on this machine (Bun.WebView) and report script errors,
                failed requests, sideways scrolling, broken images (--width 390,1280, --shot <dir>, --json)
  seed <model> --data '<json>' | --file rows.json
                Create records in the project's own database, through the model
  docs [topic]  The reference for building a project, for this version (no topic: the list)
  make:<kind> <name>
                Write a file and register it in config.ts. Kinds: model, vars, helper, event,
                route, page, layout, component (models: --draftable, --i18n)
  update        Update @njinlabs/njin and the admin panel (_admin/) to their latest versions
                (--beta, or --tag <name>, follows a prerelease channel instead;
                 --admin updates only the admin panel)`);
    process.exit(command ? 1 : 0);
}
