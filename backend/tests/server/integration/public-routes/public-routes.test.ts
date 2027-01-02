import { Hono } from "hono";
import type { Handler } from "hono";
import { expect, it } from "vitest";

const ROUTES = "../../../../routes";
const modules = import.meta.glob<{ GET: Handler }>(
  "../../../../routes/{preview/**/*,pricing,sign-up,sitemap.xml}.ts",
  { eager: true },
);
const app = new Hono();
for (const [file, { GET }] of Object.entries(modules)) {
  app.get(file.slice(ROUTES.length, -".ts".length), GET);
}

it.each([
  ["/preview/agentframe", 301, "https://agenticid.cloud/"],
  ["/preview/agentframe/about", 301, "https://agenticid.cloud/about"],
  ["/preview/agentframe/notes", 301, "https://agenticid.cloud/notes"],
  ["/pricing", 302, "/request-access"],
  ["/sign-up", 302, "/request-access"],
])("sends %s on with a %i", async (path, status, location) => {
  const response = await app.request(path);
  expect(response.status).toBe(status);
  expect(response.headers.get("location")).toBe(location);
});

it("lists the pages the docs build wrote in the sitemap", async () => {
  const pages = [{ path: "/docs/guides/first", lastmod: "2026-12-01" }];
  const env = { ASSETS: { fetch: async (): Promise<Response> => Response.json(pages) } };
  const response = await app.request("https://agenticid.cloud/sitemap.xml", {}, env);
  expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
  expect(response.headers.get("cache-control")).toBe("public, max-age=900");
  expect(await response.text()).toContain("<loc>https://agenticid.cloud/docs/guides/first</loc>");
});

it("lists the site's own pages without built files", async () => {
  const response = await app.request("https://agenticid.cloud/sitemap.xml");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("<loc>https://agenticid.cloud/about</loc>");
});
