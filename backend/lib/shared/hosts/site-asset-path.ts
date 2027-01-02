import { SITES_PREFIX } from "./developer-sites";
import type { DeveloperSite } from "./developer-sites";
import { siteBasePath } from "./site-base-path";

/**
 * Where a request to a developer site is served from: the asset path inside `public/_sites/<site>/`. The site's base path is
 * dropped and so is a trailing slash (`/docs/cli/` is `/cli`, which the build wrote as `cli.html`); the root is the site's
 * `index.html`.
 */
export function siteAssetPath(site: DeveloperSite, pathname: string): string {
  const rest = pathname.slice(siteBasePath(site).length).replace(/\/+$/, "");
  return `${SITES_PREFIX}/${site}${rest === "" ? "/" : rest}`;
}
