import { expect, it } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const template = resolve(import.meta.dir, "../../template");
const claude = join(template, ".claude");
const read = (path: string) => Bun.file(path).text();

const skills = readdirSync(join(claude, "skills"));

it("ships skills whose name is their folder and that say when to use them", async () => {
  expect(skills.sort()).toEqual([
    "njin-model",
    "njin-plan",
    "njin-plugin",
    "njin-verify",
    "njin-view",
  ]);

  for (const skill of skills) {
    const text = await read(join(claude, "skills", skill, "SKILL.md"));
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(text);
    expect(front?.[1]).toBe(skill);
    expect(front?.[2]?.length).toBeGreaterThan(40);
  }
});

it("only names njin commands that exist", async () => {
  const index = await read(resolve(import.meta.dir, "../../src/cli/index.ts"));
  const known = new Set(
    [...index.matchAll(/case "([a-z:]+)":/g)].map((m) => m[1]),
  );
  known.add("make"); // make:<kind> is dispatched by prefix

  const files = [
    ...skills.map((s) => join(claude, "skills", s, "SKILL.md")),
    join(template, "CLAUDE.md"),
    join(template, "AGENTS.md"),
  ];
  for (const file of files) {
    for (const [, command] of (await read(file)).matchAll(
      /(?:bunx|bun x) njin ([a-z]+(?::[a-z<]+)?)/g,
    )) {
      const base = command!.split(":")[0]!;
      expect(known.has(command!) || known.has(base)).toBe(true);
    }
  }
});

it("wires the hooks to a script that is there, and allows the njin commands", async () => {
  const settings = JSON.parse(await read(join(claude, "settings.json")));

  for (const entries of Object.values(settings.hooks) as {
    hooks: { command: string }[];
  }[][]) {
    for (const { hooks } of entries) {
      for (const { command } of hooks) {
        const script = command.replace(/^bun /, "");
        expect(existsSync(join(template, script))).toBe(true);
      }
    }
  }
  expect(settings.permissions.allow).toContain("Bash(bunx njin:*)");
});
