import { constants } from "node:fs";
import { open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";

const LARGEST = 4096;

/** Never follows a link and never waits for a pipe: only a real file counts. */
const FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function openFile(): Promise<FileHandle | undefined> {
  try {
    return await open(".agenticid", FLAGS);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

/** Reads the `.agenticid` file of the current folder, if there is one. */
export async function readFolderFile(): Promise<Uint8Array | undefined> {
  const handle = await openFile();
  if (!handle) return undefined;
  try {
    const stat = await handle.stat();
    // In the home folder, .agenticid is the config folder itself, not a folder selection.
    if (stat.isDirectory()) return undefined;
    if (!stat.isFile() || stat.size > LARGEST) throw new Error("Not a small file");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}
