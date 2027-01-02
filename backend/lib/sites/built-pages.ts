import { z } from "zod";

import { SITES_PREFIX } from "@/lib/hosts/developer-sites";
import type { SitemapEntry } from "@/lib/seo/sitemap-entries";

import type { StaticAssets } from "./static-assets";

const pageList = z.array(z.object({ path: z.string(), lastmod: z.string() }));

/** The public pages the docs build listed (public/_sites/pages.json), or null when this server has no built files. */
export async function builtPages(
  env: { ASSETS?: StaticAssets } | undefined,
  siteUrl: string,
): Promise<SitemapEntry[] | null> {
  const assets = env?.ASSETS;
  if (!assets) return null;
  const file = await assets.fetch(new Request(new URL(`${SITES_PREFIX}/pages.json`, siteUrl)));
  return file.ok ? pageList.parse(await file.json()) : null;
}
