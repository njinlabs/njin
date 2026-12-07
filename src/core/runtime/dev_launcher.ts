import { existsSync, type FSWatcher, watch } from "node:fs";
import { join, relative } from "node:path";

const c = { reset: "\x1b[0m", dim: "\x1b[2m", brand: "\x1b[38;5;108m" };
const say = (text: string) =>
  console.log(`${c.brand}njin${c.reset} ${c.dim}${text}${c.reset}`);

const slashed = (file: string) => file.replace(/\\/g, "/");

// The one thing a hot reload cannot pick up: a process gets its environment when it starts.
export const needsNewProcess = (file: string): boolean =>
  /^\.env(?:\..+)?$/.test(slashed(file));

// For a server that is not running (it crashed on start): which changes are worth another try.
// What Vite serves hot-updates by itself and a template is read on every request, so neither
// says anything about the server's code.
export const changesServer = (file: string): boolean => {
  const path = slashed(file);
  if (needsNewProcess(path) || /^config\.[cm]?[jt]s$/.test(path)) return true;
  if (!path.startsWith("src/")) return false;
  if (path.startsWith("src/client/") || path.startsWith("src/views/"))
    return false;

  return (
    /\.(?:[cm]?[jt]s|json)$/.test(path) &&
    !/\.(?:test|spec)\.[cm]?[jt]s$/.test(path)
  );
};

const DEBOUNCE = 150;
// How long a server gets to close its database before it is stopped.
const GRACE = 5000;

// `njin dev`: starts the server under `bun --hot` and stays out of its way. Code changes are
// reloaded inside that process (see core/runtime/hot.ts); this only starts it again for a change to
// `.env`, and for a change to the code when it has stopped.
export const launchDev = async (root: string, args: string[]) => {
  let child: ReturnType<typeof Bun.spawn> | undefined;
  let stopping = false;

  const start = () => {
    const proc = Bun.spawn([process.execPath, "--hot", ...args], {
      cwd: root,
      env: { ...process.env, NJIN_DEV_CHILD: "1", NJIN_HOT: "1" },
      stdio: ["inherit", "inherit", "inherit"],
      ipc() {},
      onExit(_, code) {
        if (child !== proc) return;
        child = undefined;
        if (stopping) return;
        // A clean exit is the user closing it (Ctrl+C reaches the child as well).
        if (code === 0) process.exit(0);
        say("stopped, waiting for changes to start again");
      },
    });
    child = proc;
  };

  const stop = async () => {
    const proc = child;
    if (!proc) return;
    child = undefined;
    // Asked, not killed: the child closes its database on the way out. Windows has no signal to
    // send, so this goes over the IPC channel.
    proc.send("shutdown");
    const timer = setTimeout(() => proc.kill(), GRACE);
    await proc.exited;
    clearTimeout(timer);
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = Promise.resolve();

  const relaunch = (file: string) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      busy = busy.then(async () => {
        say(`${file} changed, starting again`);
        await stop();
        if (!stopping) start();
      });
    }, DEBOUNCE);
  };

  const onChange = (file: string | null) => {
    if (!file) return;
    if (child ? needsNewProcess(file) : changesServer(file)) relaunch(file);
  };

  const watchers: FSWatcher[] = [];
  watchers.push(watch(root, (_, name) => onChange(name)));
  // Not the whole project: node_modules, the database and uploads change constantly.
  const src = join(root, "src");
  if (existsSync(src)) {
    watchers.push(
      watch(src, { recursive: true }, (_, name) =>
        onChange(name ? relative(root, join(src, name)) : null),
      ),
    );
  }

  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    for (const watcher of watchers) watcher.close();
    await busy;
    await stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  start();
};
