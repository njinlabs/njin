import { expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { findTopics, topicsIn } from "../../src/cli/project_docs";

const template = resolve(import.meta.dir, "../../template");
const skillsDir = join(template, ".agents/skills");
const read = (path: string) => Bun.file(path).text();
const skills = readdirSync(skillsDir).sort();

const sources = async () => [
  join(template, "AGENTS.md"),
  ...skills.map((s) => join(skillsDir, s, "SKILL.md")),
  resolve(import.meta.dir, "../../docs/commands.md"),
];

it("ships skills whose name is their folder and that say when to use them", async () => {
  expect(skills).toEqual(["edgejs", "njin", "njin-plan", "tailwind"]);

  for (const skill of skills) {
    const text = await read(join(skillsDir, skill, "SKILL.md"));
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(text);
    expect(front?.[1]).toBe(skill);
    expect(front?.[2]?.length).toBeGreaterThan(40);
  }
});

it("is one entry for every agent: AGENTS.md, with CLAUDE.md pointing at it", async () => {
  expect((await read(join(template, "CLAUDE.md"))).trim()).toBe("@AGENTS.md");

  const agents = await read(join(template, "AGENTS.md"));
  for (const skill of skills) expect(agents).toContain(`\`${skill}\``);
});

it("only names njin commands that exist", async () => {
  const index = await read(resolve(import.meta.dir, "../../src/cli/index.ts"));
  const known = new Set(
    [...index.matchAll(/case "([a-z:]+)":/g)].map((m) => m[1]),
  );
  known.add("make"); // make:<kind> is dispatched by prefix

  for (const file of await sources()) {
    for (const [, command] of (await read(file)).matchAll(
      /(?:bunx|bun x) njin ([a-z]+(?::[a-z<]+)?)/g,
    )) {
      const base = command!.split(":")[0]!;
      expect(known.has(command!) || known.has(base)).toBe(true);
    }
  }
});

it("only points at guides that exist", async () => {
  const topics = await topicsIn();

  for (const file of await sources()) {
    for (const [, topic] of (await read(file)).matchAll(
      /njin docs ([a-z][a-z-]*)/g,
    )) {
      expect(findTopics(topics, topic!).length).toBeGreaterThan(0);
    }
  }
});

it("maps every need to a guide that exists, and gives the project one command to check", async () => {
  const topics = await topicsIn();
  const agents = await read(join(template, "AGENTS.md"));

  const mapped = [...agents.matchAll(/`docs ([a-z][a-z-]*)`/g)].map(
    (m) => m[1]!,
  );
  expect(mapped.length).toBeGreaterThan(8);
  for (const topic of mapped) {
    expect(topics.some((t) => t.slug === topic)).toBe(true);
  }

  const pkg = JSON.parse(await read(join(template, "package.json")));
  expect(pkg.scripts.check).toContain("njin check");
  expect(agents).toContain("bun run check");
});
