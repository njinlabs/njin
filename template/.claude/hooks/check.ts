// Runs `njin check` for Claude Code, from two hooks (see ../settings.json):
//   PostToolUse (Edit|Write): a quick check after a file under src/ or config.ts changed
//   Stop: the full check; a failure keeps the agent working instead of letting it say "done"
// Anything printed to stderr with exit code 2 goes back to the agent.

const event = (await Bun.stdin.json().catch(() => ({}))) as {
  hook_event_name?: string;
  stop_hook_active?: boolean;
  tool_input?: { file_path?: string };
};

const stop = event.hook_event_name === "Stop";

// A second stop attempt after a failure is let through, so a problem that cannot be fixed
// does not trap the session.
if (stop && event.stop_hook_active) process.exit(0);

if (!stop) {
  const file = (event.tool_input?.file_path ?? "").replace(/\\/g, "/");
  if (!/(^|\/)(config\.ts|src\/.+\.(ts|edge))$/.test(file)) process.exit(0);
}

// In this process, from the installed package, so no `bunx` or shell has to be found.
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
process.chdir(root);
const entry = Bun.resolveSync("@njinlabs/njin", root).replace(/\\/g, "/");
const packageRoot = entry.replace(/\/src\/core\/model\/index\.ts$/, "");
const { check, formatProblem } = await import(
  `${packageRoot}/src/cli/project_check.ts`
);

const result = await check(root, stop ? {} : { tsc: false, lint: false });
if (result.ok) process.exit(0);

// Mid-task a file can be written before the one that registers it: only the full check on Stop
// is a verdict; after an edit the agent is just told what is wrong right now.
const heading = stop
  ? "njin check failed, fix this before finishing:"
  : "njin check (after this edit):";
const lines = result.problems.map((p: Parameters<typeof formatProblem>[1]) =>
  formatProblem(root, p),
);
console.error([heading, ...lines].join("\n"));
process.exit(2);
