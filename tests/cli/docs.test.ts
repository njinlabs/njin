import { expect, it } from "bun:test";
import {
  findSections,
  readReference,
  sectionsOf,
  slugOf,
} from "../../src/cli/project_docs";

it("names a topic by the first part of its heading", () => {
  expect(slugOf("Vars — user-editable settings")).toBe("vars");
  expect(slugOf("Frontend (Tailwind + Alpine.js)")).toBe("frontend");
  expect(slugOf("File-based routing")).toBe("file-based-routing");
});

it("cuts the reference at its headings, leaving a heading inside a code fence alone", () => {
  const sections = sectionsOf(
    "# T\n\n## One\n\n```md\n## not a heading\n```\n\n## Two\nbody\n",
  );

  expect(sections.map((s) => s.slug)).toEqual(["one", "two"]);
  expect(sections[0]!.body).toContain("## not a heading");
});

it("finds a topic by name or by a word in its heading", async () => {
  const sections = sectionsOf(await readReference());

  expect(findSections(sections, "models")[0]?.heading).toBe("Models");
  expect(findSections(sections, "routing")[0]?.slug).toBe("file-based-routing");
  expect(findSections(sections, "check")[0]?.body).toContain("njin check");
  expect(findSections(sections, "zzz")).toEqual([]);
});
