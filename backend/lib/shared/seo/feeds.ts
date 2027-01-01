/** The files search engines fetch from this Worker: /sitemap.xml and /robots.txt. The blog's RSS feed is the landing repo's. */
import { articles } from "@/lib/articles";
import type { BlogPost } from "@/lib/blog/posts";
import { SITE_URL } from "@/lib/brand";
import { NOTES_PUBLISHED } from "@/lib/seo/pages";

export type SitemapEntry = { path: string; lastmod: string };

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
const entry = (path: string): string => `${SITE_URL}${path === "/" ? "" : path}`;

/**
 * Every public page: the landing site, the blog and its posts, and the developer docs. `built` is the list the docs build
 * writes (landing site pages and docs pages with the date each last changed in git, public/_sites/pages.json); posts and
 * the blog index come from the posts themselves. Without that file (local development) the landing site's own pages stand in.
 */
export function sitemapEntries(built: SitemapEntry[] | null, posts: BlogPost[]): SitemapEntry[] {
  const fallback: SitemapEntry[] = [
    { path: "/", lastmod: NOTES_PUBLISHED },
    { path: "/about", lastmod: NOTES_PUBLISHED },
    { path: "/notes", lastmod: NOTES_PUBLISHED },
    ...articles.map((article) => ({ path: `/notes/${article.slug}`, lastmod: NOTES_PUBLISHED })),
  ];
  const blog: SitemapEntry[] = [
    {
      path: "/blog",
      lastmod: posts.reduce(
        (latest, post) => (post.updated > latest ? post.updated : latest),
        NOTES_PUBLISHED,
      ),
    },
    ...posts.map((post) => ({ path: `/blog/${post.slug}`, lastmod: post.updated })),
  ];
  const all = [...(built ?? fallback), ...blog];
  return [...new Map(all.map((item) => [item.path, item])).values()];
}

export const sitemapXml = (entries: SitemapEntry[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map(
      (item) =>
        `  <url>\n    <loc>${escapeXml(entry(item.path))}</loc>\n    <lastmod>${item.lastmod}</lastmod>\n  </url>`,
    )
    .join("\n")}\n</urlset>\n`;

/** The landing site welcomes crawlers and names the sitemap. The app is never indexed: its pages carry noindex (X-Robots-Tag and a meta tag), which crawlers can only read when robots.txt lets them in. */
export const robotsTxt = (host: "site" | "app"): string =>
  host === "site"
    ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
    : "User-agent: *\nAllow: /\n";
