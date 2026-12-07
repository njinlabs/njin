import { docsDir, findTopics, topicsIn } from "./project_docs";

// `njin docs [topic]`: the guides for the installed version. `--path` prints the folder.
const args = process.argv.slice(3);

if (args.includes("--path")) {
  console.log(docsDir());
  process.exit(0);
}

const topics = await topicsIn();
const query = args.join(" ");

if (!query) {
  console.log("Guides (run `njin docs <topic>`):\n");
  for (const t of topics) console.log(`  ${t.slug.padEnd(22)} ${t.title}`);
  process.exit(0);
}

const found = findTopics(topics, query);
if (found.length === 0) {
  console.error(
    `No guide matches "${query}". Guides: ${topics.map((t) => t.slug).join(", ")}`,
  );
  process.exit(1);
}
const texts = await Promise.all(found.map((t) => Bun.file(t.file).text()));
console.log(texts.join("\n\n").trim());
