import {
  docsDir,
  readTopic,
  resolveTopic,
  searchTopics,
  sectionTitle,
  type Topic,
  topicsIn,
} from "./project_docs";

// `njin docs`                  every page, by section
// `njin docs models/hooks`     one page (also `hooks`); `njin docs models` lists a section
// `njin docs --search words`   full text over every page
// `njin docs --all`            every page in one go; `--path` prints the folder
const args = process.argv.slice(3);

if (args.includes("--path")) {
  console.log(docsDir());
  process.exit(0);
}

const topics = await topicsIn();

const list = (items: Topic[]) => {
  let section = "";
  for (const t of items) {
    if (t.section !== section) {
      section = t.section;
      console.log(`\n${sectionTitle(section)}`);
    }
    console.log(`  ${t.slug.padEnd(40)} ${t.description || t.title}`);
  }
  console.log();
};

const show = async (topic: Topic) => console.log(await readTopic(topic));

if (args.includes("--all")) {
  for (const topic of topics) {
    await show(topic);
    console.log("\n---\n");
  }
  process.exit(0);
}

const searchAt = args.indexOf("--search");
if (searchAt >= 0) {
  const query = args.slice(searchAt + 1).join(" ");
  const hits = await searchTopics(topics, query);
  if (hits.length === 0) {
    console.error(`No page mentions "${query}".`);
    process.exit(1);
  }
  for (const { topic, line } of hits) {
    console.log(`${topic.slug}  ${topic.title}`);
    if (line) console.log(`    ${line}`);
  }
  console.log("\nRead one with `njin docs <slug>`.");
  process.exit(0);
}

const query = args.join(" ");
if (!query) {
  console.log(
    "Pages (read one with `njin docs <slug>`; search with `njin docs --search <words>`):",
  );
  list(topics);
  process.exit(0);
}

const found = resolveTopic(topics, query);
if (found.kind === "page") {
  await show(found.topics[0]);
} else if (found.kind === "section" || found.kind === "matches") {
  console.log(
    found.kind === "section"
      ? `${sectionTitle(found.topics[0]!.section)}: pick a page.`
      : `Several pages match "${query}": pick one.`,
  );
  list(found.topics);
} else {
  const hits = await searchTopics(topics, query, 5);
  if (hits.length === 0) {
    console.error(
      `No page matches "${query}". Run \`njin docs\` for the list.`,
    );
    process.exit(1);
  }
  console.log(`No page is named "${query}". Pages that mention it:`);
  list(hits.map((h) => h.topic));
}
