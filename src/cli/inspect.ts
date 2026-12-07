import { formatInspection, inspect } from "./project_inspect";

// `njin inspect [--json]`: what the project holds (models and their fields, vars, pages, routes).
const data = await inspect(process.cwd());

console.log(
  process.argv.includes("--json")
    ? JSON.stringify(data, null, 2)
    : formatInspection(data),
);
process.exit(data.ok ? 0 : 1);
