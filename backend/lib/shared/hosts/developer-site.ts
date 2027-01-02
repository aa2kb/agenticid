import { API_REFERENCE_PATH, DOCS_PATH } from "./developer-sites";
import type { DeveloperSite } from "./developer-sites";
import { isSiteHost } from "./is-site-host";
import { isUnder } from "./is-under";

/** Which developer site an apex address belongs to: `/docs/api-reference...` is Scalar, the rest of `/docs...` is Fumadocs. */
export function developerSite(url: URL): DeveloperSite | null {
  if (!isSiteHost(url)) return null;
  if (isUnder(url.pathname, API_REFERENCE_PATH)) return "api-reference";
  if (isUnder(url.pathname, DOCS_PATH)) return "docs";
  return null;
}
