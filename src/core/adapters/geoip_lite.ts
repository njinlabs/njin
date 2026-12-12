// The default geo adapter: geoip-lite's country data, read here rather than through the
// package. Importing geoip-lite loads its city database (about 100 MB) into every process and
// worker thread, all for a country code.
import { existsSync } from "node:fs";
import { cp, mkdir, readFile } from "node:fs/promises";
import { isIP } from "node:net";
import { dirname, join } from "node:path";
import type { GeoAdapter } from "../geo/contract";

const FILES = ["geoip-country.dat", "geoip-country6.dat"] as const;
// Each record is the first address of a range, the last one, and two letters of country code.
const V4 = { address: 4, record: 10 };
const V6 = { address: 16, record: 34 };

const packageDataDir = () =>
  join(
    dirname(Bun.resolveSync("geoip-lite/package.json", import.meta.dir)),
    "data",
  );

// A build ships the data next to what it built: the executable (`njin build`) or worker.js
// (`njin build:worker`). Running from source, it is the installed package's.
const dataDir = () =>
  [dirname(process.execPath), import.meta.dir]
    .map((dir) => join(dir, "geoip-data"))
    .find((dir) => existsSync(join(dir, FILES[0]))) ?? packageDataDir();

const ipv4Bytes = (ip: string) => Buffer.from(ip.split(".").map(Number));

const ipv6Bytes = (ip: string) => {
  // A zone ("%eth0") is not part of the address.
  const [head = "", tail] = ip.split("%")[0]!.split("::");
  const groups = (part: string) =>
    part
      ? part.split(":").flatMap((group) => {
          if (!group.includes(".")) return [Number.parseInt(group, 16)];
          const b = ipv4Bytes(group);
          return [b.readUInt16BE(0), b.readUInt16BE(2)];
        })
      : [];

  const left = groups(head);
  const right = groups(tail ?? "");
  const all =
    tail === undefined
      ? left
      : [...left, ...Array(8 - left.length - right.length).fill(0), ...right];

  const bytes = Buffer.alloc(16);
  all.forEach((group, i) => {
    bytes.writeUInt16BE(group, i * 2);
  });
  return bytes;
};

const search = (
  data: Buffer,
  { address, record }: { address: number; record: number },
  ip: Buffer,
) => {
  let low = 0;
  let high = data.length / record - 1;

  while (low <= high) {
    const middle = (low + high) >>> 1;
    const start = middle * record;
    const end = start + address;

    if (ip.compare(data, start, end) < 0) high = middle - 1;
    else if (ip.compare(data, end, end + address) > 0) low = middle + 1;
    else {
      const code = data.toString("latin1", end + address, start + record);
      return /^[A-Z]{2}$/.test(code) ? code : null;
    }
  }

  return null;
};

const geoipLiteAdapter = (): GeoAdapter => {
  let loading: Promise<Buffer[]> | undefined;
  // Read on the first lookup: a process that serves no visitor never holds it.
  const load = () => {
    loading ??= Promise.all(FILES.map((f) => readFile(join(dataDir(), f))));
    return loading;
  };

  return {
    country: async ({ ip }) => {
      if (!ip) return null;

      // An IPv4 visitor on a dual-stack socket arrives as "::ffff:1.2.3.4".
      const address = ip.replace(/^::ffff:(?=\d+\.)/i, "");
      const version = isIP(address);
      if (!version) return null;

      const [v4, v6] = await load();
      return version === 4
        ? search(v4!, V4, ipv4Bytes(address))
        : search(v6!, V6, ipv6Bytes(address));
    },

    build: async ({ outDir, log }) => {
      const source = packageDataDir();
      const target = join(outDir, "geoip-data");

      await mkdir(target, { recursive: true });
      for (const file of FILES) {
        await cp(join(source, file), join(target, file));
      }
      log("✓ Copied geoip-lite country data -> out/geoip-data");

      return {
        notes: [
          "\nNote: out/geoip-data/ must ship with the build — analytics reads the visitor's " +
            "country from it.",
        ],
      };
    },
  };
};

export default geoipLiteAdapter;
