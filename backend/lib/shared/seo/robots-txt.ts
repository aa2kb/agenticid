import { SITE_URL } from "@/lib/brand";

/** The landing site welcomes crawlers and names the sitemap. The app is never indexed: its pages carry noindex (X-Robots-Tag and a meta tag), which crawlers can only read when robots.txt lets them in. */
export const robotsTxt = (host: "site" | "app"): string =>
  host === "site"
    ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
    : "User-agent: *\nAllow: /\n";
