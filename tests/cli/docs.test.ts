import { expect, it } from "bun:test";
import { findTopics, topicsIn } from "../../src/cli/project_docs";

it("lists one guide per file, titled by its heading", async () => {
  const topics = await topicsIn();
  const models = topics.find((t) => t.slug === "models");

  expect(models?.title).toBe("Models");
  expect(topics.map((t) => t.slug)).toEqual(
    expect.arrayContaining([
      "models",
      "vars",
      "edgejs-templates",
      "testing",
      "commands",
    ]),
  );
});

it("finds a guide by name or by a word in its slug or title", async () => {
  const topics = await topicsIn();

  expect(findTopics(topics, "models")[0]?.slug).toBe("models");
  expect(findTopics(topics, "routing")[0]?.slug).toBe("file-based-routing");
  expect(findTopics(topics, "alpine")[0]?.slug).toBe("frontend");
  expect(findTopics(topics, "zzz")).toEqual([]);
});

it("documents the commands of its own CLI", async () => {
  const commands = await Bun.file(
    new URL("../../docs/commands.md", import.meta.url),
  ).text();

  for (const command of [
    "check",
    "inspect",
    "render",
    "request",
    "seed",
    "docs",
  ]) {
    expect(commands).toContain(`njin ${command}`);
  }
});
