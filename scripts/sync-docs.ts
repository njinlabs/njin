// Copies the documentation pages of the njin.run site into docs/, which ships with the package and
// is what `njin docs` reads. The site's repo is where the pages are written for now:
//
//   bun run docs:sync ../njin.run
//
// Run it before a release, and commit the result.
import { cpSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const site = resolve(process.argv[2] ?? "../njin.run");
const from = join(site, "src/views/docs-content");
const to = resolve(import.meta.dir, "../docs");

if (!existsSync(from)) {
  console.error(
    `No docs found at ${from}. Usage: bun run docs:sync <path to the njin.run repo>`,
  );
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`docs/ now mirrors ${from}`);
