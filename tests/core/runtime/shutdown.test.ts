import { afterEach, describe, expect, it } from "bun:test";
import { drainServer, setServer } from "../../../src/core/runtime/shutdown";

let release = () => {};

const serve = () => {
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived = () => {};
  const received = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  const server = Bun.serve({
    port: 0,
    fetch: async () => {
      arrived();
      await held;
      return new Response("done");
    },
  });
  setServer(server);
  return { server, received, url: `http://127.0.0.1:${server.port}` };
};

afterEach(() => {
  release();
  setServer(undefined);
});

describe("drainServer", () => {
  it("answers the request in progress before it resolves, and takes no new one", async () => {
    const { received, url } = serve();
    const answer = fetch(url).then((response) => response.text());
    await received;

    let drained = false;
    const draining = drainServer().then(() => {
      drained = true;
    });
    await Bun.sleep(50);

    expect(drained).toBe(false);
    await expect(fetch(url)).rejects.toThrow();

    release();
    expect(await answer).toBe("done");
    await draining;
    expect(drained).toBe(true);
  });

  it("gives up after the timeout on a request that never ends", async () => {
    const { server, received, url } = serve();
    const answer = fetch(url).catch(() => undefined);
    await received;

    await drainServer(50);

    await server.stop(true);
    await answer;
  });

  it("does nothing without a server", async () => {
    setServer(undefined);
    await drainServer();
  });
});
