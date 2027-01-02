import { absoluteUrl } from "./absolute-url";
import type { SitemapEntry } from "./sitemap-entries";

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const urlElement = ({ path, lastmod }: SitemapEntry): string =>
  `  <url>\n    <loc>${escapeXml(absoluteUrl(path))}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`;

/** The text of /sitemap.xml. */
export const sitemapXml = (entries: SitemapEntry[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((entry) => urlElement(entry))
    .join("\n")}\n</urlset>\n`;
