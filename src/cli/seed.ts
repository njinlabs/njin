process.env.NODE_ENV ??= "development";

const { bootProjectApp, parseArgs, readSeedFile } = await import(
  "./project_app"
);

// `njin seed <model> (--data '<json>' | --file rows.json)` or `njin seed --file all.json`
// Writes records into the project's own database, through the model so validation and hooks run.
// --file holds either a list of rows (with a model name) or { "<model>": [rows] }.
const args = parseArgs(process.argv.slice(3));
const [model] = args.positional;
const root = process.cwd();

try {
  let data: Record<string, Record<string, unknown>[]>;
  if (args.get("data") !== undefined) {
    if (!model) throw new Error("Usage: njin seed <model> --data '<json>'");
    const rows = JSON.parse(args.get("data")!);
    data = { [model]: Array.isArray(rows) ? rows : [rows] };
  } else if (args.get("file")) {
    const loaded = (await readSeedFile(root, args.get("file")!)) as unknown;
    if (Array.isArray(loaded)) {
      if (!model)
        throw new Error(
          "A file holding a list needs the model: njin seed <model> --file rows.json",
        );
      data = { [model]: loaded as Record<string, unknown>[] };
    } else {
      data = loaded as typeof data;
    }
  } else {
    throw new Error(
      "Usage: njin seed <model> --data '<json>'  |  njin seed [<model>] --file rows.json",
    );
  }

  const { app, seed } = await bootProjectApp(root, true);
  try {
    const made = await seed(data);
    for (const [prefix, count] of Object.entries(made)) {
      console.log(`created ${count} ${prefix}`);
    }
  } finally {
    await app.close();
  }
  process.exit(0);
} catch (error) {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
