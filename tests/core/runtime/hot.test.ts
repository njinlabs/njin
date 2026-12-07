import { afterEach, describe, expect, it } from "bun:test";
import { hot, oncePerProcess } from "../../../src/core/runtime/hot";

afterEach(() => {
  delete process.env.NJIN_HOT;
  hot.once.clear();
});

describe("oncePerProcess", () => {
  it("installs once under a hot reload, however many times the module is made again", () => {
    process.env.NJIN_HOT = "1";
    let installed = 0;
    for (let i = 0; i < 3; i++) oncePerProcess("x", () => installed++);
    expect(installed).toBe(1);
  });

  it("installs every time otherwise, as a module that is initialised twice expects", () => {
    let installed = 0;
    for (let i = 0; i < 3; i++) oncePerProcess("x", () => installed++);
    expect(installed).toBe(3);
  });
});
