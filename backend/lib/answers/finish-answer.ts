import type { Context } from "hono";

import { isAppHost } from "@/lib/hosts/is-app-host";
import { isRetiredAppPath } from "@/lib/is-retired-app-path";

import { isRedirect } from "./is-redirect";
import { replaceResponse } from "./replace-response";
import { retiredNotFound } from "./retired-not-found";

/** The app is never indexed: crawlers may read it (robots.txt allows it) and are told to leave it out. */
function hideFromSearch({ body, status, statusText, headers: sent }: Response): Response {
  const headers = new Headers(sent);
  headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(body, { status, statusText, headers });
}

/** What every answer of the app and its APIs gets last, nested routers and signed-out or stale sessions included. */
export function finishAnswer(c: Context, startedAt: number): void {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/workspace/")) c.header("cache-control", "private, no-store");
  if (/^\/(api|v1)\//.test(url.pathname)) {
    c.header("Server-Timing", `app;dur=${(performance.now() - startedAt).toFixed(1)}`);
  }
  // /app and everything below it is retired: a real 404, never a redirect. The page router answers "/app/" with a 301 to
  // "/app" (its trailing-slash rule), so answer that one here instead (docs/domains.md).
  if (isRetiredAppPath(url.pathname) && isRedirect(c.res)) {
    replaceResponse(c, retiredNotFound(c.req.method));
  }
  if (isAppHost(url)) c.res = hideFromSearch(c.res);
}
