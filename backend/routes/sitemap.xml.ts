import { defineHandler } from "void";

import { posts } from "@/lib/blog/posts";
import { sitemapEntries } from "@/lib/seo/sitemap-entries";
import { sitemapXml } from "@/lib/seo/sitemap-xml";
import { builtPages } from "@/server/sites/built-pages";

/** GET /sitemap.xml on the apex: the landing site, blog posts and developer docs with their last change dates . */
export const GET = defineHandler(async (c) => {
  const built = await builtPages(c.env, c.req.url);
  return c.body(sitemapXml(sitemapEntries(built, posts)), 200, {
    "content-type": "application/xml; charset=utf-8",
    "cache-control": "public, max-age=900",
  });
});
