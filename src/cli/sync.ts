#!/usr/bin/env bun
// What `njin update` does after the new njin is installed. It runs as a script of its own so that
// it is the new version's code and template that run, not the ones of the CLI that updated.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ADMIN_MARKER, installLatestAdmin } from "./admin_install";
import { SHIPPED_AGENT_GUIDES } from "./shipped_agent_guides";

const ADMIN_PACKAGE = "@njinlabs/njin-admin";
const TEMPLATE_DIR = join(import.meta.dir, "../../template");
const GUIDES = ["AGENTS.md", "CLAUDE.md"];
// Claude Code reads .claude/skills, other agents .agents/skills (see create.ts).
const SKILL_DIRS = [".agents/skills", ".claude/skills"];
const START = /^<!-- njin:start\b.*-->\r?$/gm;
const END = /^<!-- njin:end -->\r?$/gm;

export const guideHash = (text: string) =>
  new Bun.CryptoHasher("sha256")
    .update(text.replace(/\r\n/g, "\n").trimEnd())
    .digest("hex");

// Where njin's block sits, or null without exactly one well-ordered pair of markers.
const blockOf = (text: string) => {
  const starts = [...text.matchAll(START)];
  const ends = [...text.matchAll(END)];
  if (starts.length !== 1 || ends.length !== 1) return null;
  const from = starts[0]!.index;
  const to = ends[0]!.index + ends[0]![0].replace(/\r$/, "").length;
  return from < to ? { from, to } : null;
};

// The guide as it should be after the update, or null for one that is not njin's to rewrite.
const nextGuide = (
  current: string,
  latest: string,
  shipped: ReadonlySet<string>,
) => {
  const own = blockOf(current);
  if (own) {
    const next = blockOf(latest)!;
    const block = latest.slice(next.from, next.to).replace(/\r\n/g, "\n");
    const eol = current.includes("\r\n") ? "\r\n" : "\n";
    return (
      current.slice(0, own.from) +
      block.replace(/\n/g, eol) +
      current.slice(own.to)
    );
  }
  // A project from before the markers: replaced only if nobody edited it.
  return shipped.has(guideHash(current)) ? latest : null;
};

const writeIfChanged = async (path: string, text: string) => {
  if (existsSync(path)) {
    const current = await Bun.file(path).text();
    if (guideHash(current) === guideHash(text)) return false;
  }
  await mkdir(dirname(path), { recursive: true });
  await Bun.write(path, text);
  return true;
};

// Brings AGENTS.md, CLAUDE.md and njin's own skills up to the template's. Skills the project
// added are not touched.
export const syncAgentFiles = async (
  root: string,
  templateDir = TEMPLATE_DIR,
  shipped: ReadonlySet<string> = SHIPPED_AGENT_GUIDES,
) => {
  const updated: string[] = [];
  const kept: string[] = [];

  for (const name of GUIDES) {
    const latest = await Bun.file(join(templateDir, name)).text();
    const path = join(root, name);
    const next = existsSync(path)
      ? nextGuide(await Bun.file(path).text(), latest, shipped)
      : latest;
    if (next === null) kept.push(name);
    else if (await writeIfChanged(path, next)) updated.push(name);
  }

  const skillsDir = join(templateDir, ".agents/skills");
  const files = readdirSync(skillsDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  for (const file of files) {
    const relative = file.slice(skillsDir.length + 1).replaceAll("\\", "/");
    const text = await Bun.file(file).text();
    for (const dir of SKILL_DIRS) {
      if (await writeIfChanged(join(root, dir, relative), text)) {
        updated.push(`${dir}/${relative}`);
      }
    }
  }

  return { updated, kept };
};

// Points the project's @njinlabs/njin-admin (what plugin admin sides are built with) at the
// version of the panel in `_admin/`. Returns the new range, or null when nothing changed.
export const alignAdminPackage = async (root: string) => {
  const pkgPath = join(root, "package.json");
  const markerPath = join(root, "_admin", ADMIN_MARKER);
  if (!existsSync(pkgPath) || !existsSync(markerPath)) return null;

  const version = readFileSync(markerPath, "utf8").trim();
  const range = version.includes("-") ? version : `^${version}`;
  const pkg = await Bun.file(pkgPath).json();
  let changed = false;

  for (const key of ["dependencies", "devDependencies"]) {
    const current: string | undefined = pkg[key]?.[ADMIN_PACKAGE];
    // A workspace, link, file or git specifier is the project's own choice.
    if (!current || current === range || /[:/*]/.test(current)) continue;
    // Never backwards: a failed download can leave an older panel in `_admin/`.
    const pinned = current.replace(/^[\^~]/, "");
    if (/^\d/.test(pinned) && Bun.semver.order(version, pinned) === -1)
      continue;
    pkg[key][ADMIN_PACKAGE] = range;
    changed = true;
  }

  if (!changed) return null;
  await Bun.write(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  return range;
};

// The admin panel and the package that goes with it. Returns whether both are in order.
export const syncAdmin = async (root: string, beta: boolean) => {
  const panelOk = await installLatestAdmin(root, beta);
  const range = await alignAdminPackage(root);
  if (!range) return panelOk;

  console.log(`✓ ${ADMIN_PACKAGE} -> ${range}\n`);
  const install = Bun.spawn(["bun", "install"], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  });
  if ((await install.exited) === 0) return panelOk;
  console.error(`✖ "bun install" failed; run it again by hand.`);
  return false;
};

export const syncProject = async (root: string, beta: boolean) => {
  const adminOk = await syncAdmin(root, beta);
  const { updated, kept } = await syncAgentFiles(root);

  for (const file of updated) console.log(`✓ Updated ${file}`);
  for (const file of kept) {
    console.log(
      `• Kept ${file}: it was edited and has no njin markers. To have updates manage njin's part, ` +
        `put "<!-- njin:start -->" and "<!-- njin:end -->", each on its own line, around what they may replace.`,
    );
  }
  return adminOk;
};

if (import.meta.main) {
  const ok = await syncProject(process.cwd(), process.argv.includes("--beta"));
  process.exit(ok ? 0 : 1);
}
