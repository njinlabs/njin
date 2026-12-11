import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ADMIN_MARKER } from "../../src/cli/admin_install";
import {
  alignAdminPackage,
  guideHash,
  syncAgentFiles,
} from "../../src/cli/sync";

const template = resolve(import.meta.dir, "../../template");
const latest = readFileSync(join(template, "AGENTS.md"), "utf8");

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "njin-sync-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const get = (path: string) => readFileSync(join(root, path), "utf8");

describe("syncAgentFiles", () => {
  it("adds what is missing, and does nothing the second time", async () => {
    const first = await syncAgentFiles(root);
    expect(first.updated).toContain("AGENTS.md");
    expect(first.updated).toContain(".claude/skills/njin/SKILL.md");
    expect(get("CLAUDE.md")).toBe(latest);

    expect(await syncAgentFiles(root)).toEqual({ updated: [], kept: [] });
  });

  it("rewrites only the marked block, keeping the file's line endings", async () => {
    put(
      "AGENTS.md",
      "mine above\r\n<!-- njin:start -->\r\nold guide\r\n<!-- njin:end -->\r\nmine below\r\n",
    );
    await syncAgentFiles(root);

    const text = get("AGENTS.md");
    expect(text.startsWith("mine above\r\n<!-- njin:start")).toBe(true);
    expect(text.endsWith("<!-- njin:end -->\r\nmine below\r\n")).toBe(true);
    expect(text).not.toContain("old guide");
    expect(text).toContain("# njin project");
    expect(text.replaceAll("\r\n", "")).not.toContain("\n");
  });

  it("replaces an untouched guide from before the markers, and keeps an edited one", async () => {
    put("AGENTS.md", "# shipped\n");
    put("CLAUDE.md", "# shipped\nand my own note\n");

    const result = await syncAgentFiles(
      root,
      template,
      new Set([guideHash("# shipped")]),
    );

    expect(get("AGENTS.md")).toBe(latest);
    expect(get("CLAUDE.md")).toBe("# shipped\nand my own note\n");
    expect(result.kept).toEqual(["CLAUDE.md"]);
  });

  it("overwrites njin's skills and leaves the project's own", async () => {
    put(".agents/skills/njin/SKILL.md", "stale");
    put(".agents/skills/mine/SKILL.md", "mine");
    await syncAgentFiles(root);

    expect(get(".agents/skills/njin/SKILL.md")).not.toBe("stale");
    expect(get(".agents/skills/mine/SKILL.md")).toBe("mine");
    expect(existsSync(join(root, ".claude/skills/mine"))).toBe(false);
  });
});

describe("alignAdminPackage", () => {
  const project = (panel: string, spec?: string) => {
    put(`_admin/${ADMIN_MARKER}`, `${panel}\n`);
    put(
      "package.json",
      JSON.stringify({
        devDependencies: spec ? { "@njinlabs/njin-admin": spec } : {},
      }),
    );
  };
  const pinned = () =>
    JSON.parse(get("package.json")).devDependencies["@njinlabs/njin-admin"];

  it("follows the panel: a range for a stable one, exact for a prerelease", async () => {
    project("1.2.0", "^1.1.0");
    expect(await alignAdminPackage(root)).toBe("^1.2.0");
    expect(pinned()).toBe("^1.2.0");

    project("1.3.0-beta.1", "beta");
    await alignAdminPackage(root);
    expect(pinned()).toBe("1.3.0-beta.1");
  });

  it("leaves a local specifier, a newer pin and a project without it", async () => {
    for (const spec of ["workspace:*", "link:../admin", "^2.0.0", undefined]) {
      project("1.2.0", spec);
      expect(await alignAdminPackage(root)).toBeNull();
    }
  });
});
