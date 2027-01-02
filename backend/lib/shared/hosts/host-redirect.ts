/**
 * The backend handles specific paths on the apex and app hosts (docs/domains.md): the developer docs on the apex (`/docs` is Fumadocs,
 * `/docs/api-reference` is Scalar) and the app on `app.`. The landing site's pages on the apex (`/`, `/about`, `/notes`, `/blog`)
 * are served by the landing repo's own Worker on the apex catch-all route; this Worker never draws them. The two hosts the docs used to have
 * (`docs.` and `api-reference.`) only redirect to the apex. Hostnames are compared exactly and the target host is fixed,
 * so previews are untouched and nothing redirects away.
 */
import { APP_URL, SITE_URL } from "@/lib/brand";

import { APP_SECTIONS } from "./app-sections";
import { isAppHost } from "./is-app-host";
import { isSiteHost } from "./is-site-host";
import { isSitePage } from "./is-site-page";
import { isUnder } from "./is-under";
import { legacyDocsRedirect } from "./legacy-docs-redirect";

type Redirect = { location: string; status: 301 | 302 };

/** Health, API clients, Git and MCP are served directly: a redirect can drop the method or Authorization header. */
const DIRECT_PATHS = ["/api", "/v1", "/git", "/mcp"];

const isStaticFile = (pathname: string): boolean =>
  pathname.startsWith("/assets/") || /\/[^/]+\.[^/.]+$/.test(pathname);

/** Whether an apex address is a page or API of the app, which a visitor finds on the app host. */
const belongsToApp = (pathname: string): boolean =>
  !DIRECT_PATHS.some((path) => isUnder(pathname, path)) &&
  !isStaticFile(pathname) &&
  !isSitePage(pathname) &&
  APP_SECTIONS.some((section) => isUnder(pathname, `/${section}`));

/** Where a request goes when its host does not serve the path, or null when it does (or when the host is not ours). */
export function hostRedirect(url: URL): Redirect | null {
  const oldDocs = legacyDocsRedirect(url);
  if (oldDocs !== null) return { location: oldDocs, status: 301 };
  const path = url.pathname + url.search;
  if (isAppHost(url) && isSitePage(url.pathname)) return { location: SITE_URL + path, status: 301 };
  return isSiteHost(url) && belongsToApp(url.pathname)
    ? { location: APP_URL + path, status: 302 }
    : null;
}
