import { readFileSync } from "node:fs";
// Serve the browser bundle on a dedicated loopback origin. Never expose the checkout.
import { createServer, request as http } from "node:http";
import { request as https } from "node:https";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(process.argv[2] ?? fileURLToPath(new URL("../frontend", import.meta.url)));
const config = JSON.parse(readFileSync(resolve(root, "config.json"), "utf8"));
const api = new URL(config.apiUrl);
const port = Number(process.env.PORT || 4180);
const local = `127.0.0.1:${port}`;
const origin = new URL(process.env.CONSOLE_ORIGIN || `http://${local}`);
const sample = !config.clerkPublishableKey;
for (const url of [api, origin]) {
  if (
    url.href !== `${url.origin}/` ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  ) {
    throw new Error("Expected a trusted HTTPS or loopback origin");
  }
}
if (api.origin === origin.origin) {
  throw new Error("Set apiUrl to the backend, not the console listener");
}
if (!sample && !/^pk_(live|test)_[A-Za-z0-9+/=_-]+$/.test(config.clerkPublishableKey)) {
  throw new Error("Expected a Clerk publishable key");
}
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain",
};
// Console screens sit at the root ("/" is the console home); there is no /app path.
const page =
  /^\/(agents|calendar|databases|drive|inbox|items|keys|org-chart|repositories|search|settings|tasks|webhooks|sign-in|rsvp|demo)(\/|$)/;
createServer((req, res) => {
  const fail = (status) => res.writeHead(status).end();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.headers.host !== origin.host || !/^\/(?![\\/])/.test(req.url)) return fail(403);
  const path = req.url.split("?")[0];
  const read = ["GET", "HEAD"].includes(req.method);
  const loader = req.headers["x-voidpages"] === "true";
  if (
    read &&
    !loader &&
    (path === "/" ||
      page.test(path) ||
      /^\/(config\.json|licenses\.txt|index\.html|assets\/[\w.-]+\.(js|css|woff2?))$/.test(path))
  ) {
    const file = path === "/" || page.test(path) ? "index.html" : path.slice(1);
    try {
      const data = readFileSync(resolve(root, file));
      res.writeHead(200, { "Content-Type": types[extname(file)] }).end(data);
    } catch {
      fail(404);
    }
    return;
  }
  if (
    sample &&
    !(read && (path === "/api/health" || (loader && /^\/demo(?:\/[\w-]+)*$/.test(path))))
  ) {
    return fail(403);
  }
  if (!(loader && (path === "/" || page.test(path))) && !/^\/(api|sign-out)(\/|$)/.test(path)) {
    return fail(404);
  }
  if ((!read || req.headers.origin) && req.headers.origin !== origin.origin) return fail(403);
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (
      /^(accept|content-type|content-length|range|x-voidpages[\w-]*)$/.test(key) ||
      (!sample && ["cookie", "authorization"].includes(key))
    ) {
      headers[key] = value;
    }
  }
  if (!read || req.headers.origin) headers.origin = api.origin;
  const upstream = (api.protocol === "https:" ? https : http)(
    api,
    { path: req.url, method: req.method, headers },
    (response) => {
      const h = response.headers;
      if (h.location) {
        const url = new URL(h.location, api);
        if (url.origin === api.origin) {
          h.location = origin.origin + url.pathname + url.search + url.hash;
        }
      }
      for (const [key, value] of Object.entries(h)) {
        if (
          /^(content-[\w-]+|location|x-voidpages[\w-]*|accept-ranges)$/.test(key) ||
          (!sample && key === "set-cookie")
        ) {
          res.setHeader(key, value);
        }
      }
      console.log(req.method, loader ? "page data" : "API", response.statusCode);
      res.writeHead(response.statusCode);
      response.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (res.headersSent) {
      res.destroy();
    } else {
      fail(502);
    }
  });
  req.pipe(upstream);
}).listen(port, "127.0.0.1", () =>
  console.log("Console", origin.origin, sample ? "sample mode" : "Clerk enabled"),
);
