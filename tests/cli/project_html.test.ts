import { expect, it } from "bun:test";
import { parseArgs } from "../../src/cli/project_app";
import { summarizeHtml } from "../../src/cli/project_html";

it("reads what a page says about itself, and what it lacks", () => {
  const summary = summarizeHtml(`<html><head><title>Home &amp; more</title>
    <meta name="description" content="A site">
    <link rel="canonical" href="https://x.test/">
    <script>var h1 = "<h1>not a heading</h1>";</script></head>
    <body><h1>Hello <b>world</b></h1><h2>One</h2><a href="/about">About</a>
    <img src="a.png" alt="A"><img src="b.png"></body></html>`);

  expect(summary).toMatchObject({
    title: "Home & more",
    description: "A site",
    canonical: "https://x.test/",
    h1: ["Hello world"],
    h2: ["One"],
    links: ["/about"],
    images: 2,
    imagesWithoutAlt: 1,
  });
});

it("splits positional arguments from flags, switches taking no value", () => {
  const args = parseArgs([
    "GET",
    "/api/x",
    "--live",
    "--query",
    "a=1",
    "--query",
    "b=2",
  ]);

  expect(args.positional).toEqual(["GET", "/api/x"]);
  expect(args.has("live")).toBe(true);
  expect(args.all("query")).toEqual(["a=1", "b=2"]);
});
