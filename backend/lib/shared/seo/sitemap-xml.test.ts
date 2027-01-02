import { expect, it } from "vitest";

import { sitemapXml } from "./sitemap-xml";

it("writes each page with its full address and date, escaped", () => {
  const xml = sitemapXml([
    { path: "/", lastmod: "2026-12-10" },
    { path: "/blog/a&b", lastmod: "2026-12-11" },
  ]);
  expect(xml).toContain("<loc>https://agenticid.cloud</loc>");
  expect(xml).toContain("<loc>https://agenticid.cloud/blog/a&amp;b</loc>");
  expect(xml).toContain("<lastmod>2026-12-11</lastmod>");
});
