import { defineConfig } from "../../../../src/core/runtime/config";

export default defineConfig({
  models: [
    () => import("./src/models/post"),
    () => import("./src/models/ghost"),
  ],
  helpers: [() => import("./src/helpers/query")],
});
