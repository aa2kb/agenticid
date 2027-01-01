import { defineMiddleware } from "void";

import { decodeUri } from "@/lib/decode-uri";
import {
  developerSite,
  hostRedirect,
  isAppHost,
  isRetiredAppPath,
  SITES_PREFIX,
  siteAssetPath,
  siteBasePath,
} from "@/lib/hosts";
import type { DeveloperSite } from "@/lib/hosts";
import { blocksWrite, readOnly, retryWrite } from "@/server/cutover";
/** Sends each production host to what it serves, before Clerk looks at the request (backend/lib/shared/hosts.ts). */
import { CONTENT_ORIGIN, contentResponse } from "@/server/workspace/content";

/** Where the built API reference page takes its text list of operations (scripts/docs/build.mjs). */
const API_FALLBACK_MARKER = "<!--api-fallback-->";

type Assets = { fetch(request: Request): Promise<Response> };

/** Whether two spellings of a path name the same file ("$" and "%24"). */
function sameFile(a: string, b: string): boolean {
  if (a === b) return false;
  const name = decodeUri(a);
  return name !== null && name === decodeUri(b);
}

/** Serves one file of a developer site (apex /docs, /docs/api-reference) from the static assets (public/_sites/<site>/), or its own 404 page. */
async function serveSite(assets: Assets, site: DeveloperSite, request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const asset = new URL(siteAssetPath(site, url.pathname), url);
  let answer = await assets.fetch(
    new Request(asset, { method: request.method, headers: request.headers, redirect: "manual" }),
  );
  // Static assets redirect a file name with "$" (Next's docs prefetch files, "__next.….$oc$slug.__PAGE__.txt") to its "%24"
  // spelling: the same file. Serve that file at once instead of sending the browser round a redirect, which Next's prefetch
  // sometimes drops (ERR_FAILED in the console).
  const moved = answer.status >= 300 && answer.status < 400 ? answer.headers.get("location") : null;
  if (moved) {
    const target = new URL(moved, asset);
    if (target.origin === asset.origin && sameFile(target.pathname, asset.pathname)) {
      answer = await assets.fetch(
        new Request(target, {
          method: request.method,
          headers: request.headers,
          redirect: "manual",
        }),
      );
    }
  }
  const headers = new Headers(answer.headers);
  if (answer.status >= 300 && answer.status < 400) {
    // Never leak the internal prefix: send the visitor to the same site's path, under its base path on the apex.
    const location = headers.get("location");
    if (location) {
      headers.set(
        "location",
        siteBasePath(site) +
          new URL(location, url).pathname.slice(`${SITES_PREFIX}/${site}`.length),
      );
    }
    return new Response(null, { status: answer.status, headers });
  }
  if (answer.status === 404) {
    const missing = await assets.fetch(
      new Request(new URL(`${SITES_PREFIX}/${site}/404.html`, url)),
    );
    if (missing.ok) {
      return new Response(request.method === "HEAD" ? null : missing.body, {
        status: 404,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-robots-tag": "noindex",
        },
      });
    }
    return new Response("Not found", { status: 404 });
  }
  // The API reference page is drawn in the browser; its first HTML carries the list of operations as text for crawlers (backend/lib/shared/seo/api-fallback.ts).
  if (
    site === "api-reference" &&
    (answer.headers.get("content-type") ?? "").includes("text/html")
  ) {
    const html = await answer.text();
    if (html.includes(API_FALLBACK_MARKER)) {
      const { apiDocument } = await import("@/server/api/app");
      const { apiFallbackHtml } = await import("@/lib/seo/api-fallback");
      headers.delete("content-length");
      return new Response(
        request.method === "HEAD"
          ? null
          : html.replace(API_FALLBACK_MARKER, () => apiFallbackHtml(apiDocument())),
        { status: answer.status, statusText: answer.statusText, headers },
      );
    }
    return new Response(request.method === "HEAD" ? null : html, {
      status: answer.status,
      statusText: answer.statusText,
      headers,
    });
  }
  // Fumadocs' hashed build files never change.
  if (site === "docs" && url.pathname.startsWith(`${siteBasePath("docs")}/_next/static/`)) {
    headers.set("cache-control", "public, max-age=31536000, immutable");
  }
  return new Response(request.method === "HEAD" ? null : answer.body, {
    status: answer.status,
    statusText: answer.statusText,
    headers,
  });
}

/** A plain 404 for a retired /app address the page router would otherwise redirect. */
function retiredNotFound(method: string): Response {
  const body =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page not found | AgenticID</title><meta name="robots" content="noindex, nofollow"></head><body><h1>Page not found</h1><p><a href="/">Go to AgenticID</a></p></body></html>';
  return new Response(method === "HEAD" ? null : body, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export default defineMiddleware(async (c, next) => {
  const url = new URL(c.req.url);
  if (readOnly() && blocksWrite(c.req.raw.method, url.pathname)) return retryWrite();
  const start = performance.now();
  if (url.origin === CONTENT_ORIGIN) {
    const reply = await contentResponse(c.req.raw, async () => {
      await next();
      return c.res;
    });
    c.res = undefined as unknown as Response;
    c.res = reply;
    return c.res;
  }
  const redirect = hostRedirect(url);
  if (redirect) return Response.redirect(redirect.location, redirect.status);
  const site = developerSite(url);
  if (site) {
    const assets = (c.env as { ASSETS?: Assets } | undefined)?.ASSETS;
    if (!assets) return new Response("Static assets are not available", { status: 503 });
    return serveSite(assets, site, c.req.raw);
  }
  // The built files are reachable only through /docs, never by their internal path.
  if (url.pathname.startsWith(`${SITES_PREFIX}/`)) {
    return new Response("Not found", { status: 404 });
  }
  await next();
  // Apply to the final response, including nested routers and signed-out or stale sessions.
  if (url.pathname.startsWith("/api/workspace/")) c.header("cache-control", "private, no-store");
  if (/^\/(api|v1)\//.test(url.pathname)) {
    c.header("Server-Timing", `app;dur=${(performance.now() - start).toFixed(1)}`);
  }
  // /app and everything below it is retired: a real 404, never a redirect. The page router answers "/app/" with a 301 to
  // "/app" (its trailing-slash rule), so answer that one here instead (docs/domains.md).
  // Clear c.res first: Hono's setter copies the old response's headers onto the new one, which would keep the redirect's Location.
  if (isRetiredAppPath(url.pathname) && c.res.status >= 300 && c.res.status < 400) {
    c.res = undefined as unknown as Response;
    c.res = retiredNotFound(c.req.method);
  }
  // The app is never indexed: crawlers may read it (robots.txt allows it) and are told to leave it out.
  if (isAppHost(url)) {
    const headers = new Headers(c.res.headers);
    headers.set("x-robots-tag", "noindex, nofollow");
    c.res = new Response(c.res.body, {
      status: c.res.status,
      statusText: c.res.statusText,
      headers,
    });
  }
  return undefined; // The answer is `c.res`.
});
