// See index.ts for why NODE_ENV is set before anything else is imported.
process.env.NODE_ENV ??= "development";

const { bootProjectApp, parseArgs, readSeedFile } = await import(
  "./project_app"
);
const { summarizeHtml } = await import("./project_html");

// `njin render <path> [--seed file.json] [--live] [--html|--summary|--json]`
// Renders one page of the project as a browser would get it, without opening a port.
const args = parseArgs(process.argv.slice(3));
const path = args.positional[0];
if (!path?.startsWith("/")) {
  console.error(
    "Usage: njin render </path> [--seed file.json] [--live] [--html|--summary|--json]",
  );
  process.exit(1);
}

const root = process.cwd();
const { app, seed } = await bootProjectApp(root, args.has("live"));

try {
  const seeded = args.get("seed")
    ? await seed(await readSeedFile(root, args.get("seed")!))
    : {};
  const res = await app.get(path);
  const body = await res.text();
  const summary = summarizeHtml(body);
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });

  if (args.has("json")) {
    console.log(
      JSON.stringify(
        {
          status: res.status,
          headers,
          seeded,
          summary,
          html: body,
        },
        null,
        2,
      ),
    );
  } else if (args.has("summary")) {
    console.log(`HTTP ${res.status}`);
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`HTTP ${res.status} ${res.headers.get("content-type") ?? ""}`);
    console.log(body);
  }
  await app.close();
  process.exit(res.status < 400 ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  await app.close();
  process.exit(1);
}
