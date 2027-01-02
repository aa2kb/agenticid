import { Hono } from "hono";
import type { Context, MiddlewareHandler } from "hono";

import hosts from "../../../../middleware/00.hosts";

type SiteFile = { body: string; type: string };
const FILES: Readonly<Record<string, SiteFile>> = {
  "/_sites/docs/": { body: "<html>docs home</html>", type: "text/html" },
  "/_sites/docs/cli": { body: "<html>cli</html>", type: "text/html" },
  "/_sites/docs/_next/static/a.js": { body: "x", type: "text/javascript" },
  "/_sites/docs/404.html": { body: "<html>docs missing</html>", type: "text/html" },
  "/_sites/api-reference/": { body: "<html>reference</html>", type: "text/html" },
  "/_sites/api-reference/assets/scalar.js": { body: "scalar", type: "text/javascript" },
  "/_sites/api-reference/404.html": { body: "<html>reference missing</html>", type: "text/html" },
  "/_sites/docs/cli/__next.%24oc%24slug.__PAGE__.txt": { body: "prefetch", type: "text/plain" },
};

/** Static assets answer a "$" file name with a redirect to its "%24" spelling, and a folder without its slash with a redirect. */
const MOVES: Readonly<Record<string, string>> = {
  "/_sites/docs/cli/__next.$oc$slug.__PAGE__.txt":
    "/_sites/docs/cli/__next.%24oc%24slug.__PAGE__.txt",
  "/_sites/docs/guides": "/_sites/docs/guides/",
};

const ASSETS = {
  fetch: async (request: Request): Promise<Response> => {
    const path = new URL(request.url).pathname;
    const location = MOVES[path];
    if (location) return new Response(null, { status: 307, headers: { location } });
    const file = FILES[path];
    if (!file) return new Response("nope", { status: 404 });
    return new Response(file.body, { headers: { "content-type": file.type } });
  },
};

/** Asks a production host for a page, through the middleware that serves the docs before the Worker answers. */
export async function getPage(url: string, init?: RequestInit): Promise<Response> {
  const app = new Hono();
  // Void's middleware type is a Hono middleware.
  app.use("*", hosts as MiddlewareHandler);
  app.all("*", (c: Context) => c.text("worker"));
  return app.request(url, init, { ASSETS });
}
