import { readdir } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

const countSchema = z.object({ total: z.number() });

function countInFile(file: string): number {
  using database = new DatabaseSync(file, { readOnly: true });
  return countSchema.parse(database.prepare("SELECT count(*) AS total FROM _mf_objects").get())
    .total;
}

/** Counts the objects in every local R2 bucket kept in `state`. */
export async function countObjects(state: string): Promise<number> {
  const folder = path.join(state, "v3/r2/miniflare-R2BucketObject");
  const names = await readdir(folder);
  return names
    .filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")
    .reduce((total, name) => total + countInFile(path.join(folder, name)), 0);
}
