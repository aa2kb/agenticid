import { decodeUri } from "@/lib/decode-uri";

import { isRedirect } from "../answers/is-redirect";
import type { StaticAssets } from "./static-assets";

/** Whether two spellings of a path name the same file ("$" and "%24"). */
function isSameFile(path: string, other: string): boolean {
  if (path === other) return false;
  const name = decodeUri(path);
  return name !== null && name === decodeUri(other);
}

/**
 * Reads one static file. Static assets redirect a file name with "$" (Next's docs prefetch files,
 * "__next.….$oc$slug.__PAGE__.txt") to its "%24" spelling: the same file. That file is read at once instead of sending the
 * browser round a redirect, which Next's prefetch sometimes drops (ERR_FAILED in the console).
 */
export async function fetchAsset(
  assets: StaticAssets,
  address: URL,
  { method, headers }: Request,
): Promise<Response> {
  const readAsset = async (url: URL): Promise<Response> =>
    assets.fetch(new Request(url, { method, headers, redirect: "manual" }));
  const answer = await readAsset(address);
  const moved = isRedirect(answer) ? answer.headers.get("location") : null;
  if (!moved) return answer;
  const target = new URL(moved, address);
  return target.origin === address.origin && isSameFile(target.pathname, address.pathname)
    ? readAsset(target)
    : answer;
}
