/**
 * What search engines and link previews read from each public page: a unique title and description, the canonical address,
 * Open Graph and Twitter tags, and structured data (JSON-LD). The pages' `head()` functions (pages/*.server.ts) call
 * `pageHead`; the developer docs build the same tags in scripts/docs/build.ts and docs/.
 */
export type JsonLd = Record<string, unknown>;
export type PageImage = { url: string; alt: string; width?: number; height?: number };
export type Head = {
  title: string;
  meta: { name?: string; property?: string; content: string }[];
  link: { rel: string; href: string; type?: string; title?: string }[];
  script: { type: string; innerHTML: string }[];
};

export type PageSeo = {
  title: string;
  description: string;
  /** The page's path on the apex, starting with `/`. */
  path: string;
  type?: "website" | "article" | undefined;
  image?: PageImage | undefined;
  published?: string | undefined;
  modified?: string | undefined;
  jsonLd?: JsonLd[] | undefined;
  /** The blog's RSS feed link, for the pages that belong to the blog and the landing page. */
  rss?: boolean | undefined;
  noindex?: boolean | undefined;
};
