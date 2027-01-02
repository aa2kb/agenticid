import { expect, it } from "vitest";

import { articles } from "@/lib/articles";
import { parsePost } from "@/lib/blog/parse-post";

import { sitemapEntries } from "./sitemap-entries";

const post = parsePost(
  "2026-12-15-agent-inbox.md",
  "---\ntitle: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15\nkeywords: [agent email]\n---\n\nText.\n",
);

it("lists the landing site, the blog and posts once each", () => {
  const paths = sitemapEntries(null, [post]).map((entry) => entry.path);
  expect(paths).toEqual(
    expect.arrayContaining([
      "/",
      "/about",
      "/notes",
      "/blog",
      "/blog/agent-inbox",
      ...articles.map((article) => `/notes/${article.slug}`),
    ]),
  );
  expect(new Set(paths).size).toBe(paths.length);
});

it("takes the landing site and the docs from the built list when there is one", () => {
  const built = sitemapEntries([{ path: "/docs", lastmod: "2026-12-10" }], [post]);
  expect(built.map((entry) => entry.path)).toEqual(["/docs", "/blog", "/blog/agent-inbox"]);
});

it("dates the blog by its latest post, and never before the site", () => {
  const blogDate = (...updated: string[]): string | undefined =>
    sitemapEntries(
      [],
      updated.map((day) => ({ ...post, updated: day })),
    ).find((entry) => entry.path === "/blog")?.lastmod;
  expect(blogDate("2026-12-15", "2026-12-20", "2026-12-16")).toBe("2026-12-20");
  expect(blogDate("2026-12-01")).toBe("2026-12-13");
  expect(blogDate()).toBe("2026-12-13");
});
