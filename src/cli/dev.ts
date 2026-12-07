// Static imports are hoisted and evaluated before this file's own body runs, so setting
// NODE_ENV here would be too late if "../core/runtime/boot" were a static import — view.ts
// (reached transitively) reads NODE_ENV at module-load time. Dynamic imports execute in
// normal program order, so they run after the line below.
process.env.NODE_ENV ??= "development";

// `njin dev` is a small launcher that starts this same file again under `bun --hot` (the branch
// below). From then on a change to the project is a hot reload: Bun evaluates the project's
// modules again in the same process and runs this file again, which builds the app from the new
// code while the socket, the database connection and Vite stay up (see core/runtime/hot.ts).
// `--no-watch` runs the server once, in this process, with no reload.
if (
  process.env.NJIN_DEV_CHILD !== "1" &&
  !process.argv.includes("--no-watch")
) {
  const { launchDev } = await import("../core/runtime/dev_launcher");
  await launchDev(process.cwd(), process.argv.slice(1));
} else {
  const { hot, isHot, oncePerProcess } = await import("../core/runtime/hot");
  const { PortInUseError } = await import("../core/runtime/port");

  // The launcher asks for a shutdown over IPC (there is no signal to send on Windows): the same
  // path as Ctrl+C, which closes the database and Vite.
  oncePerProcess("ipc-shutdown", () => {
    process.on("message", (message) => {
      if (message !== "shutdown") return;
      process.emit("SIGINT");
      setTimeout(() => process.exit(0), 3000).unref();
    });
  });

  // A syntax error comes as Bun's own message object (not an Error), or several in an AggregateError.
  const describe = (error: unknown): string => {
    const { stack, message, errors, position } = (error ?? {}) as {
      stack?: string;
      message?: string;
      errors?: unknown[];
      position?: { file: string; line: number; column: number } | null;
    };
    if (errors?.length) return errors.map(describe).join("\n");
    const where = position
      ? ` (${position.file}:${position.line}:${position.column})`
      : "";
    return stack ?? `${message ?? String(error)}${where}`;
  };

  const run = async () => {
    const started = performance.now();
    try {
      // Inside the try: loading boot loads the project's config, and with it its models.
      const { boot } = await import("../core/runtime/boot");
      const { printBanner } = await import("../core/runtime/banner");
      await boot();

      if (hot.booted) {
        const ms = Math.round(performance.now() - started);
        console.log(
          `\x1b[38;5;108mnjin\x1b[0m \x1b[2mreloaded in ${ms}ms\x1b[0m`,
        );
      } else {
        printBanner({ mode: "development" });
      }
      hot.booted = true;
    } catch (error) {
      // Printed here, as it is: the logger's uncaught-exception handler cannot serialize a syntax
      // error out of a model or route file, which leaves nothing to read.
      console.error(
        error instanceof PortInUseError
          ? `\n${error.message}\n`
          : `\n${describe(error)}\n`,
      );

      if (error instanceof PortInUseError || !isHot()) process.exit(1);
      // Hot: nothing is lost. What was running keeps running (the new app replaces it only once it
      // is built), and the next save is another try.
      console.error(
        hot.booted
          ? "\x1b[2mreload failed, still serving the previous version\x1b[0m"
          : "\x1b[2mwaiting for changes to start\x1b[0m",
      );
      // Nothing else holds the process open before the first successful start.
      oncePerProcess("keepalive", () => {
        setInterval(() => {}, 2 ** 30);
      });
    }
  };

  // Saves can arrive faster than a reload runs: one at a time, in order.
  hot.chain = (hot.chain ?? Promise.resolve()).then(run);
  await hot.chain;
}
