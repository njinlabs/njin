import { AsyncLocalStorage } from "node:async_hooks";

// Where the dev server (Vite) listens. Its URL in a page is not fixed: a browser on this machine
// reaches it at `localhost`, a phone on the network at the machine's address, so the host is the
// one the request came in on and only the port and protocol are the dev server's own.
let dev: { protocol: string; port: string; host: string } | undefined;

export const setDevUrl = (url: string | undefined) => {
  if (!url) {
    dev = undefined;
    return;
  }
  const parsed = new URL(url);
  dev = { protocol: parsed.protocol, port: parsed.port, host: parsed.hostname };
};

export const hasDevServer = () => dev !== undefined;

// The host a request was addressed to, without its port ("192.168.1.8", "[::1]", "localhost").
export const requestHostname = (request: Request): string | undefined => {
  try {
    const host = request.headers.get("host") ?? new URL(request.url).host;
    // Through URL, so nothing but a valid hostname can end up in a page.
    return new URL(`http://${host}`).hostname || undefined;
  } catch {
    return undefined;
  }
};

const current = new AsyncLocalStorage<string | undefined>();

// Entered for the rest of a request's handling, so a template's `vite.asset()` knows which host
// the page is being built for without it being passed through every render call.
export const enterRequest = (request: Request) => {
  current.enterWith(requestHostname(request));
};

export const devOrigin = (host = current.getStore()): string | undefined => {
  if (!dev) return;
  const port = dev.port ? `:${dev.port}` : "";
  return `${dev.protocol}//${host ?? dev.host}${port}`;
};
