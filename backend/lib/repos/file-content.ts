import { parseRange } from "../drive/parse-range";
import { unsatisfiable } from "../drive/unsatisfiable";
import type { Who } from "./model";
import { openFile } from "./open-file";
import type { FileQuery } from "./open-file";

const safeName = (path: string): string =>
  (path.split("/").at(-1) ?? "").replaceAll(/[^a-zA-Z0-9._ -]/g, "_");

/** A file's bytes as a download, or the part of it that a `Range` header asks for. Never shown inline or run. */
export async function fileContent(
  who: Who,
  repoId: string,
  query: FileQuery & { range: string | undefined },
): Promise<Response> {
  const { path, blob } = await openFile(who, repoId, query);
  const range = parseRange(query.range, blob.size);
  if (range === "invalid") return unsatisfiable(blob.size);
  const part = range ? blob.slice(range.start, range.end + 1) : blob;
  return new Response(part.stream(), {
    status: range ? 206 : 200,
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${safeName(path)}"`,
      "cache-control": "private, no-store",
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
      "content-length": String(part.size),
      "accept-ranges": "bytes",
      ...(range ? { "content-range": `bytes ${range.start}-${range.end}/${blob.size}` } : {}),
    },
  });
}
