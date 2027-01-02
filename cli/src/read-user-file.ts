import { CliError, EXIT } from "./types";
import type { Io } from "./types";

/** A file the person named on the command line. */
export async function readUserFile(io: Io, path: string): Promise<Uint8Array> {
  try {
    return await io.readFile(path);
  } catch {
    throw new CliError("usage", `Cannot read ${path}`, { exit: EXIT.usage });
  }
}
