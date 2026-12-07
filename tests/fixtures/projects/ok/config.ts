import { defineConfig } from "../../../../src/core/runtime/config";

export default defineConfig({
  rootDir: import.meta.dir,
  models: [() => import("./src/models/note")],
});
