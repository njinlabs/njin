import { join } from "node:path";

// `njin docs`: the reference for building a project, in the version of njin installed. It is the
// template's CLAUDE.md, cut into one section per `##` heading, so there is one text to keep.

export type Section = { slug: string; heading: string; body: string };

export const slugOf = (heading: string) =>
  heading
    .toLowerCase()
    .split(/\s+[—–-]\s+|\s+\(/)[0]!
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const sectionsOf = (markdown: string): Section[] => {
  const sections: Section[] = [];
  let current: Section | undefined;
  let fenced = false;

  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith("```")) fenced = !fenced;
    const heading = !fenced && /^## (.+)$/.exec(line)?.[1];
    if (heading) {
      current = { slug: slugOf(heading), heading, body: "" };
      sections.push(current);
    }
    if (current) current.body += `${line}\n`;
  }
  return sections.map((s) => ({
    ...s,
    body: s.body.replace(/\n+---\n*$/, "\n").trim(),
  }));
};

export const findSections = (sections: Section[], query: string): Section[] => {
  const q = query.toLowerCase().trim();
  const exact = sections.filter((s) => s.slug === q);
  if (exact.length) return exact;
  return sections.filter(
    (s) => s.slug.includes(q) || s.heading.toLowerCase().includes(q),
  );
};

export const readReference = async (): Promise<string> =>
  Bun.file(join(import.meta.dir, "../../template/CLAUDE.md")).text();
