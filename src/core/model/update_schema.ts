import z from "zod";
import { localeMapSchema } from "./localized";

// A field nobody has to fill can be cleared, so it also takes `null`. Without this a text or a
// date reads null as "not sent", and a file refuses it.
const clearable = (field: z.ZodType) =>
  field.safeParse(undefined).success ? field.nullable() : field;

// The schema of one language of a localized field, taken back out of its map.
const perLocaleOf = (field: z.ZodType) => {
  const map = field instanceof z.ZodOptional ? field.unwrap() : field;
  return (map as z.ZodRecord<z.ZodString, z.ZodType>).valueType;
};

// What an update accepts: any field on its own, and `null` to clear one that is not required,
// per language for a localized field.
export const updateSchema = (validation: z.ZodObject) =>
  z.object(
    Object.fromEntries(
      Object.entries(validation.shape as Record<string, z.ZodType>).map(
        ([name, field]) => [
          name,
          ((field.meta()?.localized ??
          (field instanceof z.ZodOptional &&
            (field.unwrap() as z.ZodType).meta()?.localized))
            ? localeMapSchema(clearable(perLocaleOf(field)))
            : clearable(field)
          ).optional(),
        ],
      ),
    ),
  );
