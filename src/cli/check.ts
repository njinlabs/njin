import { check, formatProblem } from "./project_check";

// `njin check [--json] [--no-tsc] [--no-lint]`. Exit code 1 when anything is wrong.
const args = process.argv.slice(3);
const root = process.cwd();

const result = await check(root, {
  tsc: !args.includes("--no-tsc"),
  lint: !args.includes("--no-lint"),
});

if (args.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  for (const p of result.problems) console.log(formatProblem(root, p));
  console.log(
    result.ok
      ? `✔ ok (${result.ran.join(", ")})`
      : `\n${result.problems.length} problem(s). Checked: ${result.ran.join(", ")}`,
  );
}
process.exit(result.ok ? 0 : 1);
