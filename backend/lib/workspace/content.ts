import { APP_URL } from "@/lib/brand";

/** The origin that shows file contents, apart from the app and its session. */
export const CONTENT_ORIGIN = "https://content.agenticid.cloud";

const PREVIEW =
  /^\/api\/(?:drives\/[^/]+\/files\/[^/]+\/content|repos\/[^/]+\/content|messages\/[^/]+\/attachments\/[^/]+)$/;
const SAFE_HEADERS = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; sandbox",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
  vary: "Origin",
};
const CORS_HEADERS = {
  "access-control-allow-origin": APP_URL,
  "access-control-allow-methods": "GET",
  "access-control-allow-headers": "authorization, x-console-org, range",
  "access-control-expose-headers": "Content-Range, Content-Disposition, Accept-Ranges",
};
const KEPT_HEADERS = [
  "content-type",
  "content-disposition",
  "content-length",
  "content-range",
  "accept-ranges",
  "server-timing",
];

/** The status that refuses a request which is no preview or not from the app's own pages. */
function outsiderStatus({ url, headers }: Request): number | null {
  if (!PREVIEW.test(new URL(url).pathname)) return 404;
  return headers.get("origin") !== APP_URL || headers.has("cookie") ? 403 : null;
}

/** The status that answers the app at once: its preflight, another method or a missing bearer token or workspace. */
function earlyStatus({ method, headers }: Request): number | null {
  if (method === "OPTIONS") return 204;
  if (method !== "GET") return 405;
  const bearer = /^Bearer \S+$/i.test(headers.get("authorization") ?? "");
  return bearer && headers.get("x-console-org") ? null : 401;
}

/** Isolated origin. No session cookies, ambient credentials, redirects, pages or arbitrary backend routes. */
export async function contentResponse(
  request: Request,
  serve: () => Promise<Response>,
): Promise<Response> {
  const outsider = outsiderStatus(request);
  if (outsider !== null) return new Response(null, { status: outsider, headers: SAFE_HEADERS });
  const headers = new Headers({ ...SAFE_HEADERS, ...CORS_HEADERS });
  const early = earlyStatus(request);
  if (early !== null) return new Response(null, { status: early, headers });
  const response = await serve();
  const isRedirect = Math.floor(response.status / 100) === 3;
  if (isRedirect) return new Response(null, { status: 401, headers });
  for (const name of KEPT_HEADERS) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers });
}
