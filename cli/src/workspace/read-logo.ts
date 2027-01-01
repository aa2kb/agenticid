import { usageError } from "../flags/usage-error";
import { writeBase64 } from "../output/write-base64";
import type { Context } from "../types";

const LARGEST = 524_288;

const TYPES: ReadonlyMap<string, string> = new Map([
  ["png", "png"],
  ["svg", "svg+xml"],
  ["webp", "webp"],
]);

/** Reads a logo from a file, as the data URL the API takes. */
export async function readLogo({ io }: Context, file: string): Promise<string> {
  const type = TYPES.get(file.split(".").at(-1)?.toLowerCase() ?? "");
  if (type === undefined) throw usageError("Choose an SVG, PNG or WebP");
  const bytes = await io.readFile(file);
  if (bytes.length >= LARGEST) throw usageError("Choose a logo under 512 KiB");
  return `data:image/${type};base64,${writeBase64(bytes)}`;
}
