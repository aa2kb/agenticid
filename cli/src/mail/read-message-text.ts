import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import { readUserFile } from "../read-user-file";
import type { Context, Io } from "../types";

async function readTextFile(io: Io, path: string): Promise<string> {
  return path === "-" ? io.stdin() : new TextDecoder().decode(await readUserFile(io, path));
}

async function readGivenText(context: Context): Promise<string | undefined> {
  const text = readText(context, "text");
  const file = readText(context, "text-file");
  if (text !== undefined && file !== undefined) {
    throw usageError("Use --text or --text-file, not both");
  }
  if (file !== undefined) return readTextFile(context.io, file);
  return text === "-" ? context.io.stdin() : text;
}

/** Reads the text of a message: from a flag, a file or standard input. */
export async function readMessageText(context: Context): Promise<string> {
  const text = await readGivenText(context);
  if (text !== undefined && text.trim() !== "") return text;
  throw usageError("Give the message with --text, --text-file or `--text -` (standard input)");
}
