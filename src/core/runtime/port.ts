import { connect } from "node:net";
import { networkInterfaces } from "node:os";

export class PortInUseError extends Error {
  constructor(
    readonly port: number,
    detail = "",
  ) {
    super(`Port ${port} is already in use.${detail}`);
    this.name = "PortInUseError";
  }
}

// Probed by connecting, not by binding: on Windows a second bind to a taken port succeeds without
// an error and the requests keep going to the first process, so a failed bind is no signal there.
export const isPortInUse = async (port: number): Promise<boolean> => {
  const probe = (host: string) =>
    new Promise<boolean>((resolve) => {
      const socket = connect({ port, host });
      socket.setTimeout(500);
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("timeout", () => {
        socket.destroy();
        resolve(false);
      });
      // Refused (nothing listens there), or the address family is not available.
      socket.once("error", () => resolve(false));
    });

  return (await Promise.all([probe("127.0.0.1"), probe("::1")])).some(Boolean);
};

// The first free port after `from`.
export const findFreePort = async (
  from: number,
  attempts = 20,
): Promise<number | undefined> => {
  for (let port = from; port < from + attempts && port <= 65535; port++) {
    if (!(await isPortInUse(port))) return port;
  }
};

// The port the server actually listens on: it can differ from the configured one in development,
// where a busy default port is skipped (see modules/elysia.ts).
let listening: number | undefined;

export const setListeningPort = (port: number | undefined) => {
  listening = port;
};

export const getListeningPort = () => listening;

// The addresses another device on the network reaches this machine on.
export const lanAddresses = (): string[] =>
  Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((entry) => entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);
