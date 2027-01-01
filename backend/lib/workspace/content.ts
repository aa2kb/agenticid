import { APP_URL } from "@/lib/brand";

export const CONTENT_ORIGIN = "https://content.agenticid.cloud";
const preview =
  /^\/api\/(?:drives\/[^/]+\/files\/[^/]+\/content|repos\/[^/]+\/content|messages\/[^/]+\/attachments\/[^/]+)$/;

/** Isolated origin. No session cookies, ambient credentials, redirects, pages or arbitrary backend routes. */
export async function contentResponse(request: Request, serve: () => Promise<Response>) {
  const { pathname } = new URL(request.url);
  const headers = new Headers({
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex",
    vary: "Origin",
  });
  const refuse = (status: number): Response => new Response(null, { status, headers });
  if (!preview.test(pathname)) return refuse(404);
  if (request.headers.get("origin") !== APP_URL || request.headers.has("cookie")) {
    return refuse(403);
  }
  headers.set("access-control-allow-origin", APP_URL);
  headers.set("access-control-allow-methods", "GET");
  headers.set("access-control-allow-headers", "authorization, x-console-org, range");
  headers.set("access-control-expose-headers", "Content-Range, Content-Disposition, Accept-Ranges");
  if (request.method === "OPTIONS") return refuse(204);
  if (request.method !== "GET") return refuse(405);
  if (
    !/^Bearer \S+$/i.test(request.headers.get("authorization") ?? "") ||
    !request.headers.get("x-console-org")
  ) {
    return refuse(401);
  }
  const response = await serve();
  if (response.status >= 300 && response.status < 400) return refuse(401);
  for (const key of [
    "content-type",
    "content-disposition",
    "content-length",
    "content-range",
    "accept-ranges",
    "server-timing",
  ]) {
    const value = response.headers.get(key);
    if (value) headers.set(key, value);
  }
  return new Response(response.body, { status: response.status, headers });
}
