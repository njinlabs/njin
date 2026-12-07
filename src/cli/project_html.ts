// A short read of a rendered page: what an agent checks first, without reading the whole HTML.

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const meta = (html: string, name: string) => {
  const tag = new RegExp(
    `<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`,
    "i",
  ).exec(html)?.[0];
  return tag ? /content=["']([^"']*)["']/i.exec(tag)?.[1] : undefined;
};

export const summarizeHtml = (html: string) => {
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  const all = (tag: string) =>
    [
      ...body.matchAll(
        new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"),
      ),
    ]
      .map((m) => text(m[1]!))
      .filter(Boolean);
  const images = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);

  return {
    title: all("title")[0] ?? null,
    description: meta(html, "description") ?? null,
    canonical:
      /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["']/i.exec(
        html,
      )?.[1] ?? null,
    ogTitle: meta(html, "og:title") ?? null,
    h1: all("h1"),
    h2: all("h2"),
    links: [...body.matchAll(/<a\b[^>]*href=["']([^"']*)["']/gi)].map(
      (m) => m[1]!,
    ),
    images: images.length,
    imagesWithoutAlt: images.filter((tag) => !/\balt=/i.test(tag)).length,
    // The page's visible text, to see that the content made it onto the page.
    text: text(body).slice(0, 1500),
  };
};
