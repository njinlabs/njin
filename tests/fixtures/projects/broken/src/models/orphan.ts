import z from "zod";
import { makeModel, text } from "../../../../../../src/core/model";

export default makeModel("orphan", {
  name: "Orphan",
  searchFields: ["name"],
  schema: z.object({ name: text({ label: "Name" }) }),
});
