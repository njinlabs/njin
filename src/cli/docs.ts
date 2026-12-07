import { findSections, readReference, sectionsOf } from "./project_docs";

// `njin docs [topic]`: the reference for building a project, for the installed version.
const sections = sectionsOf(await readReference());
const query = process.argv.slice(3).join(" ");

if (!query) {
  console.log("Topics (run `njin docs <topic>`):\n");
  for (const s of sections) console.log(`  ${s.slug.padEnd(24)} ${s.heading}`);
  process.exit(0);
}

const found = findSections(sections, query);
if (found.length === 0) {
  console.error(
    `No topic matches "${query}". Topics: ${sections.map((s) => s.slug).join(", ")}`,
  );
  process.exit(1);
}
console.log(found.map((s) => s.body).join("\n\n"));
