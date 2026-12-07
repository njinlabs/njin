import { describe, expect, it } from "bun:test";
import {
  devOrigin,
  enterRequest,
  requestHostname,
  setDevUrl,
} from "../../../src/core/http/dev_origin";

const req = (host: string) =>
  new Request("http://ignored/", { headers: { host } });

describe("requestHostname", () => {
  it("drops the port and keeps the host the request came in on", () => {
    expect(requestHostname(req("192.168.1.8:3000"))).toBe("192.168.1.8");
    expect(requestHostname(req("localhost:3000"))).toBe("localhost");
    expect(requestHostname(req("[::1]:3000"))).toBe("[::1]");
  });

  it("gives nothing for a host that is not one", () => {
    expect(requestHostname(req("not a host/../x"))).toBeUndefined();
  });
});

describe("devOrigin", () => {
  it("is nothing until the dev server is known", () => {
    setDevUrl(undefined);
    expect(devOrigin("192.168.1.8")).toBeUndefined();
  });

  it("takes the port of the dev server and the host the page was asked on", () => {
    setDevUrl("http://localhost:5174/");
    expect(devOrigin("192.168.1.8")).toBe("http://192.168.1.8:5174");
    expect(devOrigin()).toBe("http://localhost:5174");
  });

  it("follows the request it was entered for", async () => {
    setDevUrl("http://localhost:5173/");
    await new Promise<void>((done) => {
      setTimeout(() => {
        enterRequest(req("10.0.0.4:3000"));
        expect(devOrigin()).toBe("http://10.0.0.4:5173");
        done();
      });
    });
  });
});
