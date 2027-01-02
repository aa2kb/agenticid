import { SITES_PREFIX } from "@/lib/hosts/developer-sites";
import type { DeveloperSite } from "@/lib/hosts/developer-sites";

import type { StaticAssets } from "./static-assets";

/** A developer site's own 404 page, or a plain 404 without one. */
export async function siteNotFound(
  assets: StaticAssets,
  site: DeveloperSite,
  request: Request,
): Promise<Response> {
  const page = new URL(`${SITES_PREFIX}/${site}/404.html`, request.url);
  const missing = await assets.fetch(new Request(page));
  if (!missing.ok) return new Response("Not found", { status: 404 });
  return new Response(request.method === "HEAD" ? null : missing.body, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
