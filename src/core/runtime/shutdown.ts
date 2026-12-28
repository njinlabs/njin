import type { Server } from "bun";

// The HTTP server to drain before the process exits. elysia.ts sets it and db.ts drains it ahead of
// closing the database; it is kept here so that neither module has to import the other. A worker
// has no server of its own (see worker.ts).
let server: Server<unknown> | null | undefined;

export const setServer = (value: Server<unknown> | null | undefined) => {
  server = value;
};

// Under the 10 seconds a container runtime waits after SIGTERM before it kills the process, so the
// database still gets closed when a request never ends.
const DRAIN_TIMEOUT_MS = 8000;

// Stops taking connections and waits for the requests in progress to be answered.
export const drainServer = async (timeout = DRAIN_TIMEOUT_MS) => {
  if (!server) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    server.stop(),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeout);
    }),
  ]);
  clearTimeout(timer);
};
