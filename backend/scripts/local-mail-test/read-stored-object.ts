import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { BACKEND_FOLDER } from "./backend-folder.ts";
import { runTool } from "./run-tool.ts";
import { WORKER_CONFIG } from "./worker-config.ts";

const configSchema = z.object({
  r2_buckets: z.array(z.object({ binding: z.string(), bucket_name: z.string() })),
});

async function findBucket(): Promise<string> {
  const text = await readFile(path.join(BACKEND_FOLDER, WORKER_CONFIG), "utf8");
  const { r2_buckets: buckets } = configSchema.parse(JSON.parse(text));
  const storage = buckets.find(({ binding }) => binding === "STORAGE");
  if (!storage) throw new Error("The built Worker has no STORAGE bucket");
  return storage.bucket_name;
}

/** Reads one object from the local bucket, or nothing when it is not there. */
export async function readStoredObject(
  state: string,
  key: string,
  env: NodeJS.ProcessEnv,
): Promise<Uint8Array | undefined> {
  const file = path.join(state, "stored.eml");
  const source = ["--local", "--persist-to", state, "-c", WORKER_CONFIG, "--file", file];
  const args = ["r2", "object", "get", `${await findBucket()}/${key}`, ...source];
  const { isOk } = await runTool("wrangler", args, env);
  return isOk ? new Uint8Array(await readFile(file)) : undefined;
}
