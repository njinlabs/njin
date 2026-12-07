process.env.NODE_ENV ??= "development";

const { bootProjectApp, parseArgs, readSeedFile } = await import(
  "./project_app"
);

// `njin request <METHOD> </path> [--body '<json>'] [--query k=v] [--header k:v]
//                [--as admin | --token njt:...] [--seed file.json] [--live]`
// Calls the project's API in-process. Without --live it runs on an empty in-memory database
// (--seed fills it), and `--as admin` signs in as a user with full access. With --live it uses
// the project's own database, where an account is never made for you: pass a --token.
const args = parseArgs(process.argv.slice(3));
const [method, path] = args.positional;
if (!method || !path?.startsWith("/")) {
  console.error(
    "Usage: njin request <METHOD> </path> [--body '<json>'] [--query k=v] [--as admin|--token t] [--seed file.json] [--live]",
  );
  process.exit(1);
}

const live = args.has("live");
const root = process.cwd();
const { app, seed } = await bootProjectApp(root, live);

try {
  const seeded = args.get("seed")
    ? await seed(await readSeedFile(root, args.get("seed")!))
    : {};

  let as: string | { id: string } | undefined = args.get("token");
  if (!as && args.get("as") === "admin") {
    if (live) {
      throw new Error(
        "--as admin makes a user, which --live would leave in your database. Pass --token instead.",
      );
    }
    as = await app.createUser();
  }

  const query = Object.fromEntries(
    args.all("query").map((pair) => {
      const i = pair.indexOf("=");
      return [pair.slice(0, i), pair.slice(i + 1)];
    }),
  );
  const headers = Object.fromEntries(
    args.all("header").map((pair) => {
      const i = pair.indexOf(":");
      return [pair.slice(0, i).trim(), pair.slice(i + 1).trim()];
    }),
  );
  const rawBody = args.get("body");

  const res = await app.request(
    method.toUpperCase() as "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path,
    {
      query,
      headers,
      as,
      body: rawBody === undefined ? undefined : JSON.parse(rawBody),
    },
  );

  const text = await res.text();
  let shown = text;
  try {
    shown = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    // Not JSON: shown as it came.
  }

  if (Object.keys(seeded).length)
    console.log(`seeded ${JSON.stringify(seeded)}`);
  console.log(`HTTP ${res.status}`);
  console.log(shown);
  await app.close();
  process.exit(res.status < 400 ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  await app.close();
  process.exit(1);
}
