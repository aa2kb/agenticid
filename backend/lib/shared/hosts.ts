/**
 * The backend handles specific paths on the apex and app hosts (docs/domains.md): the developer docs on the apex (`/docs` is Fumadocs,
 * `/docs/api-reference` is Scalar) and the app on `app.`. The landing site's pages on the apex (`/`, `/about`, `/notes`, `/blog`)
 * are served by the landing repo's own Worker on the apex catch-all route; this Worker never draws them. The two hosts the docs used to have
 * (`docs.` and `api-reference.`) only redirect to the apex. Hostnames are compared exactly and the target host is fixed,
 * so previews are untouched and nothing redirects away.
 */
import {
  API_REFERENCE_URL,
  APP_URL,
  DOCS_URL,
  LEGACY_API_REFERENCE_URL,
  LEGACY_DOCS_URL,
  SITE_URL,
} from "@/lib/brand";

const SITE_HOST = new URL(SITE_URL).hostname;
const APP_HOST = new URL(APP_URL).hostname;
const LEGACY_DOCS_HOST = new URL(LEGACY_DOCS_URL).hostname;
const LEGACY_API_REFERENCE_HOST = new URL(LEGACY_API_REFERENCE_URL).hostname;
const DOCS_PATH = new URL(DOCS_URL).pathname;
const API_REFERENCE_PATH = new URL(API_REFERENCE_URL).pathname;

/** The app's own host: its pages are never indexed (middleware/00.hosts.ts sends `X-Robots-Tag: noindex`). */
export const isAppHost = (url: URL): boolean => url.hostname === APP_HOST;

export const isSiteHost = (url: URL): boolean => url.hostname === SITE_HOST;

/** The developer sites: static files built into public/_sites/<site>/ (scripts/docs/build.mjs), served by middleware/00.hosts.ts. */
export type DeveloperSite = "docs" | "api-reference";
export const SITES_PREFIX = "/_sites";

const under = (pathname: string, base: string): boolean =>
  pathname === base || pathname.startsWith(`${base}/`);

/** The address a developer site is served under, on the apex. */
export const siteBasePath = (site: DeveloperSite): string =>
  site === "api-reference" ? API_REFERENCE_PATH : DOCS_PATH;

/** Which developer site an apex address belongs to: `/docs/api-reference...` is Scalar, the rest of `/docs...` is Fumadocs. */
export function developerSite(url: URL): DeveloperSite | null {
  if (!isSiteHost(url)) return null;
  if (under(url.pathname, API_REFERENCE_PATH)) return "api-reference";
  if (under(url.pathname, DOCS_PATH)) return "docs";
  return null;
}

/** The one dynamic path the docs need: the OpenAPI document (with the CLI x-codeSamples), same-origin for the Scalar page. */
export const isOpenApiDocument = (url: URL): boolean => url.pathname === "/api/openapi.json";

/**
 * Where a request to a developer site is served from: the asset path inside `public/_sites/<site>/`. The site's base path is
 * dropped and so is a trailing slash (`/docs/cli/` is `/cli`, which the build wrote as `cli.html`); the root is the site's
 * `index.html`.
 */
export function siteAssetPath(site: DeveloperSite, pathname: string): string {
  const rest = pathname.slice(siteBasePath(site).length).replace(/\/+$/, "");
  return `${SITES_PREFIX}/${site}${rest === "" ? "/" : rest}`;
}

const isDocsPath = (pathname: string): boolean => under(pathname, DOCS_PATH);

/** The landing site's own pages, served on the apex by the landing Worker (docs/domains.md); the app host sends them there. */
const isLandingPage = (pathname: string): boolean =>
  under(pathname, "/about") || under(pathname, "/notes") || under(pathname, "/blog");

/** The retired console prefix (lib/shared/safe-path.ts): a real 404 on every host, never a redirect (docs/domains.md). */
export { isRetiredAppPath } from "@/lib/safe-path";

/**
 * The first path segments that belong to the app host (pages and APIs): an apex address under one of them still goes there.
 * Any other apex address is unknown: it gets a real 404 page, never a redirect and never the home page .
 * backend/tests/server/apex-paths.test.ts fails when a page or route folder is neither here nor a landing page.
 */
export const APP_SECTIONS = [
  // The console's screens, at the root of the app host (pages/*.server.ts).
  "agents",
  "calendar",
  "databases",
  "drive",
  "inbox",
  "items",
  "keys",
  "org-chart",
  "repositories",
  "search",
  "settings",
  "tasks",
  "webhooks",
  "demo",
  "sign-in",
  "sign-up",
  "sign-out",
  "request-access",
  "rsvp",
  "preview",
  "pricing",
  "api",
  "v1",
  "mcp",
  "git",
];
const isAppPath = (pathname: string): boolean =>
  APP_SECTIONS.some((section) => under(pathname, `/${section}`));

const isStaticFile = (pathname: string): boolean =>
  pathname.startsWith("/assets/") || /\/[^/]+\.[^/.]+$/.test(pathname);

type Redirect = { location: string; status: 301 | 302 };

export function hostRedirect(url: URL): Redirect | null {
  const tail = (path: string): string => (path === "/" ? "" : path) + url.search;
  // The two old docs hosts are gone: every path keeps working on the apex (permanent, deep links included).
  if (url.hostname === LEGACY_DOCS_HOST) {
    return { location: DOCS_URL + tail(url.pathname), status: 301 };
  }
  if (url.hostname === LEGACY_API_REFERENCE_HOST) {
    if (isOpenApiDocument(url)) {
      return { location: SITE_URL + url.pathname + url.search, status: 301 };
    }
    return { location: API_REFERENCE_URL + tail(url.pathname), status: 301 };
  }
  const onSite = isSiteHost(url);
  // The docs and the landing site's pages live on the apex; an old app-host address of either goes there.
  if (url.hostname === APP_HOST && (isDocsPath(url.pathname) || isLandingPage(url.pathname))) {
    return { location: SITE_URL + url.pathname + url.search, status: 301 };
  }
  if (onSite) {
    // Serve health, API clients, Git and MCP directly. A redirect can drop the method or Authorization header.
    if (["/api", "/v1", "/git", "/mcp"].some((path) => under(url.pathname, path))) return null;
    if (
      url.pathname === "/" ||
      isStaticFile(url.pathname) ||
      isDocsPath(url.pathname) ||
      isLandingPage(url.pathname)
    ) {
      return null;
    }
    return isAppPath(url.pathname)
      ? { location: APP_URL + url.pathname + url.search, status: 302 }
      : null;
  }
  return null;
}
