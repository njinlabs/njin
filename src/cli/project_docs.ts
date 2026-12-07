import { readdirSync } from "node:fs";
import { join } from "node:path";

// `njin docs`: the guides for building a project, as Markdown in docs/ of the installed package,
// so what an agent reads is always the version the project runs on.

export type Topic = { slug: string; title: string; file: string };

export const docsDir = () => join(import.meta.dir, "../../docs");

export const topicsIn = async (dir = docsDir()): Promise<Topic[]> => {
  const topics: Topic[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".md")) continue;
    const file = join(dir, name);
    const title = /^# (.+)$/m.exec(await Bun.file(file).text())?.[1] ?? name;
    topics.push({ slug: name.replace(/\.md$/, ""), title, file });
  }
  return topics;
};

export const findTopics = (topics: Topic[], query: string): Topic[] => {
  const q = query.toLowerCase().trim();
  const exact = topics.filter((t) => t.slug === q);
  if (exact.length) return exact;
  return topics.filter(
    (t) => t.slug.includes(q) || t.title.toLowerCase().includes(q),
  );
};
