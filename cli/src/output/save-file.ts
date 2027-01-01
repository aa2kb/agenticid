import { readFilledText } from "../flags/read-filled-text";
import type { Context } from "../types";
import { showAnswer } from "./show-answer";

/** Saves a downloaded file under `--out`, or prints its bytes when no path was given. */
export async function saveFile(context: Context, bytes: Uint8Array): Promise<void> {
  const path = readFilledText(context, "out");
  if (path === undefined) {
    context.io.bytes(bytes);
    return;
  }
  await context.io.writeFile(path, bytes);
  const saved = { path, sizeBytes: bytes.length };
  showAnswer(context, saved, () => `Saved ${path} (${bytes.length} bytes)\n`);
}
