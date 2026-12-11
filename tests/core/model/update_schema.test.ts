import { describe, expect, it, mock } from "bun:test";
import * as realConfig from "../../../src/core/runtime/config";
import { useTestDb } from "../../helpers/test_db";

mock.module("../../../src/core/runtime/config", () => ({
  ...realConfig,
  getConfig: () => ({ i18n: { locales: ["id", "en"], defaultLocale: "id" } }),
}));

const db = await useTestDb();

const { makeModel } = await import("../../../src/core/model/index");
const { updateSchema } = await import("../../../src/core/model/update_schema");
const { makeVars } = await import("../../../src/core/vars");
const { text } = await import("../../../src/core/model/data_type/text");
const { date } = await import("../../../src/core/model/data_type/date");
const { numeric } = await import("../../../src/core/model/data_type/numeric");
const { relation } = await import("../../../src/core/model/data_type/relation");
const z = (await import("zod")).default;

const unique = (base: string) =>
  `${base}_${crypto.randomUUID().replace(/-/g, "")}`;

const build = async () => {
  const author = makeModel(unique("author"), {
    name: "Author",
    searchFields: [],
    schema: z.object({ name: text({ label: "Name" }) }),
  });
  const article = makeModel(unique("article"), {
    name: "Article",
    i18n: true,
    draftable: true,
    searchFields: ["title"],
    schema: z.object({
      title: text({ label: "Title", localized: true }),
      note: text({ label: "Note", localized: true }, (r) => r.optional()),
      cover: relation({ label: "Cover", localized: false }, author, (r) =>
        r.optional(),
      ),
      views: numeric({ label: "Views" }, (r) => r.optional()),
      seen: date({ label: "Seen" }, (r) => r.optional()),
    }),
  });
  await db.sync([
    author.def,
    article.def,
    article.i18nDef,
    article.publishedDef,
  ]);
  const ann = await author.create({ name: "Ann" });
  return { article, ann };
};

describe("updateSchema", () => {
  it("takes null for a field that is not required, per language too", async () => {
    const { article } = await build();
    const schema = updateSchema(article.validation);

    expect(
      schema.parse({
        note: { en: null },
        cover: null,
        views: null,
        seen: null,
      }),
    ).toEqual({ note: { en: null }, cover: null, views: null, seen: null });
  });

  it("still refuses null for a required field and an unknown language", async () => {
    const { article } = await build();
    const schema = updateSchema(article.validation);

    expect(schema.safeParse({ title: { en: null } }).success).toBe(false);
    expect(schema.safeParse({ note: { fr: null } }).success).toBe(false);
  });

  it("leaves out what was not sent, and an empty text", async () => {
    const { article } = await build();
    const schema = updateSchema(article.validation);

    expect(schema.parse({})).toEqual({});
    expect(schema.parse({ note: { en: "" } }).note).toEqual({ en: undefined });
  });

  it("clears what is stored, and publishing carries the empty value", async () => {
    const { article, ann } = await build();
    const schema = updateSchema(article.validation);
    const created = await article.create({
      title: { id: "Halo", en: "Hello" },
      note: { id: "catatan", en: "note" },
      cover: ann.id,
      views: 3,
      seen: "2026-01-02T00:00:00.000Z",
    } as never);
    await article.publish(created.id);

    await article.update(
      created.id,
      schema.parse({
        note: { en: null },
        cover: null,
        views: null,
        seen: null,
      }) as never,
    );
    await article.publish(created.id);

    // The working copy has every language; what is live is read one at a time.
    const working = (await article.show(created.id)) as any;
    const live = (locale: string) =>
      article.published.show(created.id, {
        locale,
        fallback: false,
      }) as Promise<any>;
    const [id, en] = [await live("id"), await live("en")];

    expect([working.note.id, id.note]).toEqual(["catatan", "catatan"]);
    for (const value of [
      working.note.en,
      working.cover,
      working.views,
      working.seen,
      en.note,
      en.cover,
      en.views,
      en.seen,
    ]) {
      expect(value ?? null).toBeNull();
    }
  });
});

describe("clearing a setting", () => {
  it("goes back to nothing, in one language and in all", async () => {
    const group = makeVars(unique("page"), {
      name: "Page",
      i18n: true,
      schema: z.object({
        heading: text({ label: "Heading", localized: true }, (r) =>
          r.optional(),
        ),
        phone: text({ label: "Phone" }, (r) => r.optional()),
      }),
    });
    await group.update({
      heading: { id: "Halo", en: "Hello" },
      phone: "123",
    } as never);

    await group.update(
      updateSchema(group.validation).parse({
        heading: { en: null },
        phone: null,
      }) as never,
    );

    const found = (await group.get()) as any;
    expect(found.heading.id).toBe("Halo");
    expect(found.heading.en ?? null).toBeNull();
    expect(found.phone ?? null).toBeNull();
  });
});
