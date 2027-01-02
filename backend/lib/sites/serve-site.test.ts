import { expect, it, vi } from "vitest";

import type { DeveloperSite } from "@/lib/hosts/developer-sites";

import { serveSite } from "./serve-site";

vi.mock("../api/api-document", () => ({
  apiDocument: (): object => ({ paths: { "/v1/me": { get: { summary: "Who you are" } } } }),
}));

const HTML = { "content-type": "text/html" };
const FILES: Record<string, () => Response> = {
  "/_sites/docs/": () => new Response("home", { headers: { ...HTML, etag: "1" } }),
  "/_sites/docs/_next/static/a.js": () => new Response("script"),
  "/_sites/docs/404.html": () => new Response("docs missing", { headers: HTML }),
  "/_sites/docs/guides": () => Response.redirect("https://agenticid.cloud/_sites/docs/guides/"),
  "/_sites/docs/$a.txt": () =>
    new Response(null, { status: 307, headers: { location: "%24a.txt" } }),
  "/_sites/docs/%24a.txt": () => new Response("prefetch"),
  "/_sites/docs/$b.txt": () =>
    new Response(null, {
      status: 307,
      headers: { location: "https://files.example.com/_sites/docs/%24b.txt" },
    }),
  "/_sites/docs/same": () => new Response(null, { status: 304 }),
  "/_sites/api-reference/": () =>
    new Response("<main><!--api-fallback--></main>", {
      headers: { ...HTML, "content-length": "32" },
    }),
  "/_sites/api-reference/plain": () =>
    new Response("<main></main>", { headers: { ...HTML, "content-length": "13" } }),
};
const assets = {
  fetch: vi.fn(
    async (request: Request): Promise<Response> =>
      FILES[new URL(request.url).pathname]?.() ?? new Response("nope", { status: 404 }),
  ),
};
const loadPage = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const site: DeveloperSite = path.startsWith("/docs/api-reference") ? "api-reference" : "docs";
  return serveSite(assets, site, new Request(`https://agenticid.cloud${path}`, init));
};

it.each(["POST", "PUT", "DELETE", "OPTIONS"])("only reads: refuses %s", async (method) => {
  const response = await loadPage("/docs", { method });
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("GET, HEAD");
  expect(await response.text()).toBe("Method not allowed");
});

it("answers HEAD with the headers alone and passes the request's headers on", async () => {
  const response = await loadPage("/docs", { method: "HEAD", headers: { "if-none-match": "1" } });
  expect(response.headers.get("etag")).toBe("1");
  expect(await response.text()).toBe("");
  const asked = assets.fetch.mock.lastCall?.[0];
  expect(asked).toMatchObject({ method: "HEAD", redirect: "manual" });
  expect(asked?.headers.get("if-none-match")).toBe("1");
});

it("caches only the hashed build files for good", async () => {
  const hashed = await loadPage("/docs/_next/static/a.js");
  expect(hashed.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect((await loadPage("/docs")).headers.get("cache-control")).toBeNull();
});

it("follows a file name to its other spelling, on the same origin only", async () => {
  expect(await (await loadPage("/docs/$a.txt")).text()).toBe("prefetch");
  const elsewhere = await loadPage("/docs/$b.txt");
  expect(elsewhere.status).toBe(307);
  expect(elsewhere.headers.get("location")).toBe("/docs/%24b.txt");
});

it("never shows the internal prefix in a redirect", async () => {
  const response = await loadPage("/docs/guides");
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe("/docs/guides/");
});

it("keeps an unchanged file's 304", async () => {
  const response = await loadPage("/docs/same");
  expect(response.status).toBe(304);
  expect(response.headers.has("location")).toBe(false);
});

it("answers a missing page with the site's own 404", async () => {
  const response = await loadPage("/docs/nothing");
  expect(response.status).toBe(404);
  expect(Object.fromEntries(response.headers)).toEqual({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex",
  });
  expect(await response.text()).toBe("docs missing");
  expect(await (await loadPage("/docs/nothing", { method: "HEAD" })).text()).toBe("");
});

it("answers a plain 404 when the site has no 404 page", async () => {
  const response = await loadPage("/docs/api-reference/nothing");
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("Not found");
});

it("writes the operations into the first HTML of the API reference", async () => {
  const response = await loadPage("/docs/api-reference");
  const html = await response.text();
  expect(html).toContain("<code>GET /v1/me</code>: Who you are");
  expect(html).not.toContain("<!--api-fallback-->");
  expect(response.headers.get("content-length")).toBeNull();
  const head = await loadPage("/docs/api-reference", { method: "HEAD" });
  expect(await head.text()).toBe("");
  expect(head.headers.get("content-type")).toBe("text/html");
});

it("leaves another reference page as it is", async () => {
  const response = await loadPage("/docs/api-reference/plain");
  expect(await response.text()).toBe("<main></main>");
  expect(response.headers.get("content-length")).toBe("13");
});
