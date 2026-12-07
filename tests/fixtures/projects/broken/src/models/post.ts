import z from "zod";
import { makeModel, relation, text } from "../../../../../../src/core/model";
import orphan from "./orphan";

export default makeModel("post", {
  name: "Post",
  searchFields: ["title"],
  schema: z.object({
    title: text({ label: "Title" }),
    // orphan is a model, but config.ts never registers it.
    topic: relation({ label: "Topic" }, orphan, (z) => z.optional()),
  }),
});
