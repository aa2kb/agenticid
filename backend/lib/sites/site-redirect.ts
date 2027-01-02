import { SITES_PREFIX } from "@/lib/hosts/developer-sites";
import type { DeveloperSite } from "@/lib/hosts/developer-sites";
import { siteBasePath } from "@/lib/hosts/site-base-path";

/**
 * A redirect between the static files, as the visitor may see it: to the same site's path under its base path on the apex,
 * never with the internal prefix.
 */
export function siteRedirect(site: DeveloperSite, answer: Response, url: URL): Response {
  const headers = new Headers(answer.headers);
  const location = headers.get("location");
  if (location) {
    const path = new URL(location, url).pathname.slice(`${SITES_PREFIX}/${site}`.length);
    headers.set("location", siteBasePath(site) + path);
  }
  return new Response(null, { status: answer.status, headers });
}
