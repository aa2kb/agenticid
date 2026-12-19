import { defineHandler } from "void";
import { posts } from "@/lib/blog/posts";
import { rssXml } from "@/lib/seo/feeds";

/** GET /blog/rss.xml: the blog's RSS feed . */
export const GET = defineHandler((c) => c.body(rssXml(posts), 200, { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=900" }));
