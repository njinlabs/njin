import z from "zod";
import { file, makeModel, text } from "../../../../../../src/core/model";

export default makeModel("note", {
  name: "Note",
  searchFields: ["title"],
  schema: z.object({
    title: text({ label: "Title" }),
    cover: file({ label: "Cover" }, (z) => z.optional()),
  }),
});
