import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const OWNER_FOLDER = 0o700;
const OWNER_FILE = 0o600;

/** Writes a sign-in file: its folder and the file are for their owner only. */
export async function writePrivateFile(path: string, data: Uint8Array): Promise<void> {
  const folder = dirname(path);
  await mkdir(folder, { recursive: true, mode: OWNER_FOLDER });
  await writeFile(path, data, { mode: OWNER_FILE });
  await chmod(path, OWNER_FILE);
  await chmod(folder, OWNER_FOLDER);
}
