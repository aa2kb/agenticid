/** Sends each production host to what it serves, before Clerk looks at the request (backend/lib/shared/hosts/host-redirect.ts). */
import { defineMiddleware } from "void";

import { developerSite } from "@/lib/hosts/developer-site";
import { SITES_PREFIX } from "@/lib/hosts/developer-sites";
import { hostRedirect } from "@/lib/hosts/host-redirect";
import { finishAnswer } from "@/server/answers/finish-answer";
import { replaceResponse } from "@/server/answers/replace-response";
import { readOnly } from "@/server/cutover";
import { blocksWrite } from "@/server/cutover/blocks-write";
import { retryWrite } from "@/server/cutover/retry-write";
import { serveSite } from "@/server/sites/serve-site";
import type { StaticAssets } from "@/server/sites/static-assets";
import { CONTENT_ORIGIN, contentResponse } from "@/server/workspace/content";

type Bindings = { ASSETS?: StaticAssets };

/** The answer of a host or path that never reaches the app; null for a request the app itself answers. */
async function answerBeforeApp(
  request: Request,
  env: Bindings | undefined,
): Promise<Response | null> {
  const url = new URL(request.url);
  const redirect = hostRedirect(url);
  if (redirect) return Response.redirect(redirect.location, redirect.status);
  const site = developerSite(url);
  if (site) {
    const assets = env?.ASSETS;
    if (!assets) return new Response("Static assets are not available", { status: 503 });
    return serveSite(assets, site, request);
  }
  // The built files are reachable only through /docs, never by their internal path.
  return url.pathname.startsWith(`${SITES_PREFIX}/`)
    ? new Response("Not found", { status: 404 })
    : null;
}

export default defineMiddleware(async (c, next) => {
  const url = new URL(c.req.url);
  if (readOnly() && blocksWrite(c.req.raw.method, url.pathname)) return retryWrite();
  const startedAt = performance.now();
  if (url.origin === CONTENT_ORIGIN) {
    const reply = await contentResponse(c.req.raw, async () => {
      await next();
      return c.res;
    });
    replaceResponse(c, reply);
    return c.res;
  }
  const early = await answerBeforeApp(c.req.raw, c.env);
  if (early) return early;
  await next();
  finishAnswer(c, startedAt);
  return c.res;
});
