import { afterAll, describe, expect, it } from "bun:test";
import {
  findFreePort,
  isPortInUse,
  lanAddresses,
} from "../../../src/core/runtime/port";

const taken = Bun.serve({ port: 0, fetch: () => new Response("x") });
afterAll(() => taken.stop(true));

describe("isPortInUse", () => {
  it("sees a port something listens on", async () => {
    expect(await isPortInUse(taken.port!)).toBe(true);
  });

  it("sees a free port", async () => {
    const free = Bun.serve({ port: 0, fetch: () => new Response("x") });
    const port = free.port!;
    free.stop(true);
    expect(await isPortInUse(port)).toBe(false);
  });
});

describe("findFreePort", () => {
  it("skips what is taken", async () => {
    const found = await findFreePort(taken.port!);
    expect(found).toBeGreaterThan(taken.port!);
  });

  it("gives up after the attempts it was allowed", async () => {
    expect(await findFreePort(taken.port!, 1)).toBeUndefined();
  });
});

describe("lanAddresses", () => {
  it("lists IPv4 addresses that are not loopback", () => {
    for (const ip of lanAddresses()) expect(ip).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
    expect(lanAddresses()).not.toContain("127.0.0.1");
  });
});
