import { KINDS, type Kind, make } from "./project_make";

// `njin make:<kind> <name> [--draftable] [--i18n]`
const kind = process.argv[2]!.slice("make:".length) as Kind;
const name = process.argv[3];

if (!KINDS.includes(kind) || !name || name.startsWith("--")) {
  console.error(
    `Usage: njin make:<${KINDS.join("|")}> <name>  (models take --draftable and --i18n)`,
  );
  process.exit(1);
}

try {
  const result = await make(process.cwd(), kind, name, {
    draftable: process.argv.includes("--draftable"),
    i18n: process.argv.includes("--i18n"),
  });
  for (const file of result.files) console.log(`created ${file}`);
  for (const entry of result.registered)
    console.log(`registered in config.ts  ${entry}`);
  console.log("Next: edit it, then run `njin check`.");
} catch (error) {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
