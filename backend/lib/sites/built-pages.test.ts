import { expect, it, vi } from "vitest";

import { builtPages } from "./built-pages";

const SITEMAP = "https://agenticid.cloud/sitemap.xml";
const pages = [{ path: "/docs", lastmod: "2026-12-01" }];

it("reads the list the docs build wrote", async () => {
  const fetch = vi.fn(async (_request: Request) => Response.json(pages));
  expect(await builtPages({ ASSETS: { fetch } }, SITEMAP)).toEqual(pages);
  expect(fetch.mock.lastCall?.[0].url).toBe("https://agenticid.cloud/_sites/pages.json");
});

it("has no list without built files", async () => {
  expect(await builtPages(undefined, SITEMAP)).toBeNull();
  const fetch = vi.fn(async () => new Response("Not found", { status: 404 }));
  expect(await builtPages({ ASSETS: { fetch } }, SITEMAP)).toBeNull();
});

it("refuses a list that is not one of pages", async () => {
  const fetch = vi.fn(async () => Response.json([{ path: 1 }]));
  await expect(builtPages({ ASSETS: { fetch } }, SITEMAP)).rejects.toThrow("lastmod");
});
