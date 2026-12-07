import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// `njin docs`: the documentation, as Markdown in docs/ of the installed package, so what an agent
// reads is the version the project runs on. Same pages and layout as njin.run/docs:
// docs/<NN-section>/<NN-page>.md with `title` and `description` in the frontmatter.

export type Topic = {
  section: string;
  page: string;
  // "models/hooks": what you type after `njin docs`.
  slug: string;
  title: string;
  description: string;
  file: string;
};

export const docsDir = () => join(import.meta.dir, "../../docs");

const strip = (name: string) => name.replace(/^\d+-/, "").replace(/\.md$/, "");

const SECTION_TITLES: Record<string, string> = {
  "rest-api": "REST API",
  "ai-agents": "AI agents",
};
export const sectionTitle = (section: string) =>
  SECTION_TITLES[section] ??
  section.charAt(0).toUpperCase() + section.slice(1).replace(/-/g, " ");

export const parsePage = (source: string) => {
  const m = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const data: Record<string, string> = {};
  if (!m) return { data, body: source };
  for (const line of m[1]!.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { data, body: source.slice(m[0].length) };
};

export const topicsIn = async (dir = docsDir()): Promise<Topic[]> => {
  const topics: Topic[] = [];
  const sections = readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort();

  for (const folder of sections) {
    for (const name of readdirSync(join(dir, folder)).sort()) {
      if (!name.endsWith(".md")) continue;
      const file = join(dir, folder, name);
      const { data } = parsePage(await Bun.file(file).text());
      const section = strip(folder);
      const page = strip(name);
      topics.push({
        section,
        page,
        slug: `${section}/${page}`,
        title: data.title ?? page,
        description: data.description ?? "",
        file,
      });
    }
  }
  return topics;
};

export const readTopic = async (topic: Topic) =>
  parsePage(await Bun.file(topic.file).text()).body.trim();

export type Resolved =
  | { kind: "page"; topics: [Topic] }
  | { kind: "section" | "matches"; topics: Topic[] }
  | { kind: "none"; topics: [] };

// "models/hooks", "hooks", "models" (a whole section) or any words of a title or description.
export const resolveTopic = (topics: Topic[], query: string): Resolved => {
  const q = query
    .toLowerCase()
    .trim()
    .replace(/^\/?(docs\/)?/, "");

  const exact = topics.find((t) => t.slug === q);
  if (exact) return { kind: "page", topics: [exact] };

  const byPage = topics.filter((t) => t.page === q);
  if (byPage.length === 1) return { kind: "page", topics: [byPage[0]!] };

  const bySection = topics.filter((t) => t.section === q);
  if (bySection.length) return { kind: "section", topics: bySection };

  const matches = topics.filter((t) =>
    [t.slug, t.title, t.description].some((s) => s.toLowerCase().includes(q)),
  );
  if (matches.length === 1) return { kind: "page", topics: [matches[0]!] };
  if (matches.length) return { kind: "matches", topics: matches };
  return { kind: "none", topics: [] };
};

export type Hit = { topic: Topic; score: number; line?: string };

// Full text: every word has to appear somewhere in a page; a title or description hit weighs more.
export const searchTopics = async (
  topics: Topic[],
  query: string,
  limit = 10,
): Promise<Hit[]> => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const hits: Hit[] = [];
  for (const topic of topics) {
    const body = await readTopic(topic);
    const text = body.toLowerCase();
    const head = `${topic.title} ${topic.description}`.toLowerCase();
    if (!words.every((w) => text.includes(w) || head.includes(w))) continue;

    let score = 0;
    for (const w of words) {
      score +=
        (head.includes(w) ? 8 : 0) + Math.min(text.split(w).length - 1, 10);
    }
    const line =
      body
        .split(/\r?\n/)
        .find((l) => words.every((w) => l.toLowerCase().includes(w))) ??
      body.split(/\r?\n/).find((l) => l.toLowerCase().includes(words[0]!));
    hits.push({ topic, score, line: line?.trim().slice(0, 140) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
};
