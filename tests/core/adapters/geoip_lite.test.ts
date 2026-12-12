import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import geoip from "geoip-lite";
import geoipLiteAdapter from "../../../src/core/adapters/geoip_lite";

const adapter = geoipLiteAdapter();
const country = (ip: string | null) =>
  adapter.country({ ip, headers: new Headers() });

describe("geoipLiteAdapter", () => {
  // The adapter reads geoip-lite's files itself, so the package is what it must agree with.
  const ips = [
    "8.8.8.8",
    "1.1.1.1",
    "103.28.248.1",
    "200.1.1.1",
    "::ffff:8.8.8.8",
    "2001:4860:4860::8888",
    "2001:4860:4860:0:0:0:0:8888",
    "2400:cb00::1",
    "2a00:1450:4001::200e",
    // Spread over the whole IPv4 space, ranges the data doesn't list included.
    ...Array.from(
      { length: 500 },
      (_, i) => `${(i * 7) % 224}.${(i * 13) % 256}.${(i * 29) % 256}.1`,
    ),
  ];

  it("finds the same country as geoip-lite", async () => {
    for (const ip of ips) {
      const expected = geoip.lookup(ip)?.country || null;
      expect([ip, await country(ip)]).toEqual([ip, expected]);
    }
  });

  it("knows no country for private and missing addresses", async () => {
    for (const ip of [null, "", "127.0.0.1", "192.168.1.1", "::1", "nope"]) {
      expect(await country(ip)).toBeNull();
    }
  });

  it("ships only the country data with a build", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "njin-geo-"));
    try {
      await adapter.build!({ target: "worker", outDir, log: () => {} });
      const has = (file: string) =>
        existsSync(join(outDir, "geoip-data", file));
      expect(has("geoip-country.dat")).toBe(true);
      expect(has("geoip-country6.dat")).toBe(true);
      expect(has("geoip-city.dat")).toBe(false);
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
