import type { Server } from "bun";
import type { AnyElysia } from "elysia";
import type { ViteDevServer } from "vite";
import type { DbAdapter } from "../db/contract";

// `njin dev` runs under `bun --hot`: on a change Bun evaluates the project's modules again, in the
// same process, and runs the entry again. Only `globalThis` survives that, so what is expensive
// or exclusive to rebuild lives here: the socket, the database connection and the Vite server.
// Everything else (models, routes, hooks, helpers, config) is made again from the new code.
type HotState = {
  // Names of what was installed once per process (signal handlers and the like).
  once: Set<string>;
  // Whether the server came up at least once: a later run is a reload.
  booted: boolean;
  server?: Server<unknown>;
  app?: AnyElysia;
  adapter?: DbAdapter;
  adapterKey?: string;
  chain?: Promise<void>;
  vite?: ViteDevServer;
  viteKey?: string;
  adminContract?: number;
};

const global = globalThis as typeof globalThis & { __njinHot?: HotState };

global.__njinHot ??= { once: new Set(), booted: false };

export const hot: HotState = global.__njinHot;

// Set by `njin dev` for the process it runs under `bun --hot`. Without it (a test, `njin start`,
// `--no-watch`) nothing here is kept, and a module that is initialised twice starts from scratch.
export const isHot = () => process.env.NJIN_HOT === "1";

// Runs `install` the first time only when hot; every time otherwise. For what is registered on the
// process, which would pile up with one more copy on each reload.
export const oncePerProcess = (name: string, install: () => void) => {
  if (isHot()) {
    if (hot.once.has(name)) return;
    hot.once.add(name);
  }
  install();
};
