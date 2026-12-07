import { describe, expect, it } from "bun:test";
import {
  changesServer,
  needsNewProcess,
} from "../../../src/core/runtime/dev_launcher";

describe("needsNewProcess", () => {
  it("is the environment files, which a process reads when it starts", () => {
    for (const file of [".env", ".env.local", ".env.production"]) {
      expect(needsNewProcess(file)).toBe(true);
    }
  });

  it("is nothing a hot reload can pick up", () => {
    for (const file of [
      "config.ts",
      "src/models/post.ts",
      "src/client/main.ts",
    ]) {
      expect(needsNewProcess(file)).toBe(false);
    }
  });
});

describe("changesServer", () => {
  it("is server code, config and env files", () => {
    for (const file of [
      "src/models/post.ts",
      "src/routes/api/posts.ts",
      "src/plugins/seo/index.ts",
      "src/data.json",
      "config.ts",
      ".env",
    ]) {
      expect(changesServer(file)).toBe(true);
    }
  });

  it("leaves what Vite or the renderer picks up by itself", () => {
    for (const file of [
      "src/client/main.ts",
      "src/client/app.css",
      "src/views/pages/index.edge",
      "src/plugins/seo/admin/index.tsx",
      "src/models/post.test.ts",
      "static/logo.svg",
      "data/db/LOG",
      "vite.config.ts",
    ]) {
      expect(changesServer(file)).toBe(false);
    }
  });

  it("reads Windows separators", () => {
    expect(changesServer("src\\models\\post.ts")).toBe(true);
    expect(changesServer("src\\client\\main.ts")).toBe(false);
  });
});
