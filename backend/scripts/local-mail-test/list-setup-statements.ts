import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DATABASE_FOLDER = path.resolve(import.meta.dirname, "../../db");

/** The migrations in order, then the sample workspace and address. */
export async function listSetupStatements(): Promise<readonly string[]> {
  const names = await readdir(path.join(DATABASE_FOLDER, "migrations"));
  const migrations = names.filter((name) => name.endsWith(".sql")).toSorted();
  const files = [...migrations.map((name) => `migrations/${name}`), "seeds/m0-test.sql"];
  return Promise.all(files.map(async (file) => readFile(path.join(DATABASE_FOLDER, file), "utf8")));
}
