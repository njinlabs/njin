import { expect, it } from "bun:test";
import {
  parsePage,
  readTopic,
  resolveTopic,
  searchTopics,
  topicsIn,
} from "../../src/cli/project_docs";

it("lists every page of the site, by section, with its title and description", async () => {
  const topics = await topicsIn();
  const hooks = topics.find((t) => t.slug === "models/hooks");

  expect(hooks?.title).toBe("Hooks");
  expect(hooks?.description).toContain("before or after");
  expect(topics.map((t) => t.section)).toEqual(
    expect.arrayContaining([
      "getting-started",
      "models",
      "vars",
      "website",
      "extending",
      "rest-api",
      "access-control",
      "ai-agents",
      "operations",
    ]),
  );
  expect(topics.length).toBeGreaterThan(40);
});

it("finds a page by its slug, by its name, or by a section or a word", async () => {
  const topics = await topicsIn();

  expect(resolveTopic(topics, "models/hooks").topics[0]?.slug).toBe(
    "models/hooks",
  );
  expect(resolveTopic(topics, "/docs/models/hooks").topics[0]?.slug).toBe(
    "models/hooks",
  );
  expect(resolveTopic(topics, "hooks").kind).toBe("page");

  const section = resolveTopic(topics, "models");
  expect(section.kind).toBe("section");
  expect(section.topics.length).toBeGreaterThan(5);

  expect(resolveTopic(topics, "zzzzzz").kind).toBe("none");
});

it("searches the text of every page", async () => {
  const topics = await topicsIn();
  const hits = await searchTopics(topics, "purgeStatic");

  expect(hits[0]?.topic.slug).toBe("website/static-caching");
  expect(hits[0]?.line).toContain("purgeStatic");
  expect(await searchTopics(topics, "zzzzzz qqqqq")).toEqual([]);
});

it("reads the body without the frontmatter", async () => {
  const topics = await topicsIn();
  const body = await readTopic(
    topics.find((t) => t.slug === "operations/command-line")!,
  );

  expect(body.startsWith("# The njin command")).toBe(true);
  expect(parsePage("---\ntitle: A\n---\nB").data.title).toBe("A");
});

it("documents every command of its own CLI", async () => {
  const topics = await topicsIn();
  const page = await readTopic(
    topics.find((t) => t.slug === "operations/command-line")!,
  );

  for (const command of [
    "check",
    "inspect",
    "make",
    "render",
    "request",
    "seed",
    "browse",
    "docs",
  ]) {
    expect(page).toContain(`njin ${command}`);
  }
});
