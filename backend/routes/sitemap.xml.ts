import { defineHandler } from "void";

import { posts } from "@/lib/blog/posts";
import { SITES_PREFIX } from "@/lib/hosts";
import { sitemapEntries, sitemapXml } from "@/lib/seo/feeds";
import type { SitemapEntry } from "@/lib/seo/feeds";

/** GET /sitemap.xml on the apex: the landing site, blog posts and developer docs with their last change dates . */
export const GET = defineHandler(async (c) => {
  const assets = (c.env as { ASSETS?: { fetch(request: Request): Promise<Response> } } | undefined)
    ?.ASSETS;
  let built: SitemapEntry[] | null = null;
  if (assets) {
    const file = await assets.fetch(new Request(new URL(`${SITES_PREFIX}/pages.json`, c.req.url)));
    if (file.ok) built = (await file.json()) as SitemapEntry[];
  }
  return c.body(sitemapXml(sitemapEntries(built, posts)), 200, {
    "content-type": "application/xml; charset=utf-8",
    "cache-control": "public, max-age=900",
  });
});
