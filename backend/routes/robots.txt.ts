import { defineHandler } from "void";

import { isSiteHost } from "@/lib/hosts/is-site-host";
import { robotsTxt } from "@/lib/seo/robots-txt";

/** GET /robots.txt: the apex points crawlers to the sitemap; the app host is not indexed . */
export const GET = defineHandler((c) =>
  c.body(robotsTxt(isSiteHost(new URL(c.req.url)) ? "site" : "app"), 200, {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "public, max-age=3600",
  }),
);
