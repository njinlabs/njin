import { expect, it } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../fixtures/projects/ok");
const cli = resolve(import.meta.dir, "../../src/cli/index.ts");

const njin = async (...args: string[]) => {
  const proc = Bun.spawn(["bun", cli, ...args], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code: await proc.exited, out, err };
};

it("renders a page without a port", async () => {
  const { code, out } = await njin("render", "/", "--summary");

  expect(code).toBe(0);
  expect(out).toContain("HTTP 200");
  expect(out).toContain("Hello");
});

it("answers a missing page with its status and a failing exit code", async () => {
  const { code, out } = await njin("render", "/nowhere");

  expect(code).toBe(1);
  expect(out).toContain("HTTP 404");
});

it("calls the API as a signed-in user on a seeded, throwaway database", async () => {
  const seed = resolve(root, "seed.json");
  const { code, out } = await njin(
    "request",
    "GET",
    "/api/note",
    "--as",
    "admin",
    "--seed",
    seed,
  );

  expect(code).toBe(0);
  expect(out).toContain('seeded {"note":1}');
  expect(out).toContain('"title": "First"');
});

it("is refused without credentials", async () => {
  const { code, out } = await njin("request", "GET", "/api/note");

  expect(code).toBe(1);
  expect(out).toContain("HTTP 401");
});
