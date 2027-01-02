import { CliError, EXIT } from "./types";
import type { Io } from "./types";

const isMissing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/** The text of one of the CLI's own files, or null when there is none. A file that is there but closed stops the command. */
export async function readIfPresent(io: Io, path: string): Promise<string | null> {
  try {
    return new TextDecoder().decode(await io.readFile(path));
  } catch (error) {
    if (isMissing(error)) return null;
    throw new CliError("usage", `Cannot read ${path}`, { exit: EXIT.usage });
  }
}
