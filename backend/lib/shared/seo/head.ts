import type { BlogFaq, BlogPost } from "@/lib/blog/posts";
/**
 * What search engines and link previews read from each public page : a unique title and
 * description, the canonical address, Open Graph and Twitter tags, and structured data (JSON-LD). The pages' `head()`
 * functions (pages/*.server.ts) call `pageHead`; the developer docs build the same tags in scripts/docs/build.mjs and
 * docs/.
 */
import { PRODUCT_NAME, SITE_URL } from "@/lib/brand";

export const SITE_DESCRIPTION =
  "Give every AI agent a work identity: an address, files, a calendar, tasks and databases, from the first email to the finished work.";
export const OG_IMAGE = {
  url: `${SITE_URL}/og/agenticid.png`,
  width: 1200,
  height: 630,
  alt: "AgenticID: a work identity for every AI agent",
};
export const LOGO_URL = `${SITE_URL}/icon-512.png`;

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

export const absolute = (path: string): string =>
  /^https?:\/\//.test(path) ? path : `${SITE_URL}${path === "/" ? "" : path}`;

/** JSON-LD for a script tag: `<` is escaped so no text inside can close the tag. */
export const jsonLdScript = (data: JsonLd | JsonLd[]): { type: string; innerHTML: string } => ({
  type: "application/ld+json",
  innerHTML: JSON.stringify(
    Array.isArray(data)
      ? { "@context": "https://schema.org", "@graph": data }
      : { "@context": "https://schema.org", ...data },
  ).replaceAll("<", String.raw`\u003c`),
});

export function pageHead(page: PageSeo): Head {
  const url = absolute(page.path);
  const image: PageImage = page.image ?? OG_IMAGE;
  const meta: Head["meta"] = [
    { name: "description", content: page.description },
    {
      name: "robots",
      content: page.noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large",
    },
    { property: "og:type", content: page.type ?? "website" },
    { property: "og:site_name", content: PRODUCT_NAME },
    { property: "og:locale", content: "en_US" },
    { property: "og:title", content: page.title },
    { property: "og:description", content: page.description },
    { property: "og:url", content: url },
    { property: "og:image", content: image.url },
    { property: "og:image:alt", content: image.alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: page.title },
    { name: "twitter:description", content: page.description },
    { name: "twitter:image", content: image.url },
    { name: "twitter:image:alt", content: image.alt },
  ];
  if (image.width && image.height) {
    meta.push(
      { property: "og:image:width", content: String(image.width) },
      { property: "og:image:height", content: String(image.height) },
    );
  }
  if (page.type === "article" && page.published) {
    meta.push({ property: "article:published_time", content: page.published });
  }
  if (page.type === "article" && page.modified) {
    meta.push({ property: "article:modified_time", content: page.modified });
  }
  const link: Head["link"] = [{ rel: "canonical", href: url }];
  if (page.rss) {
    link.push({
      rel: "alternate",
      type: "application/rss+xml",
      title: `${PRODUCT_NAME} blog`,
      href: `${SITE_URL}/blog/rss.xml`,
    });
  }
  return {
    title: page.title,
    meta,
    link,
    script: (page.jsonLd ?? []).length > 0 ? [jsonLdScript(page.jsonLd!)] : [],
  };
}

export const organizationLd = (): JsonLd => ({
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: PRODUCT_NAME,
  url: SITE_URL,
  logo: LOGO_URL,
  description: SITE_DESCRIPTION,
});

/** The publisher written in full, for pages whose structured data stands alone. */
export const publisherLd = (): JsonLd => ({
  "@type": "Organization",
  name: PRODUCT_NAME,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: LOGO_URL },
});

export const websiteLd = (): JsonLd => ({
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: PRODUCT_NAME,
  url: SITE_URL,
  publisher: { "@id": `${SITE_URL}/#organization` },
});

export const softwareApplicationLd = (): JsonLd => ({
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#software`,
  name: PRODUCT_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  image: OG_IMAGE.url,
  publisher: { "@id": `${SITE_URL}/#organization` },
});

/** A trail like Home > Blog > Post; the last item is the page itself. */
export const breadcrumbLd = (trail: { name: string; path: string }[]): JsonLd => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: absolute(item.path),
  })),
});

export const faqLd = (items: BlogFaq[]): JsonLd => ({
  "@type": "FAQPage",
  mainEntity: items.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
});

const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export const blogPostingLd = (post: BlogPost): JsonLd => ({
  "@type": "BlogPosting",
  "@id": `${SITE_URL}/blog/${post.slug}#post`,
  mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE_URL}/blog/${post.slug}` },
  headline: post.title,
  description: post.description,
  image: [post.image ? absolute(post.image.src) : OG_IMAGE.url],
  datePublished: post.date,
  dateModified: post.updated,
  author: { "@type": "Organization", name: post.author, url: SITE_URL },
  publisher: publisherLd(),
  keywords: post.keywords.join(", "),
  wordCount: countWords(post.body),
  inLanguage: "en",
});

export const blogPostSeo = (post: BlogPost): PageSeo => {
  const suffix = ` | ${PRODUCT_NAME}`;
  const title =
    post.seoTitle !== post.title || post.title.length + suffix.length > 60
      ? post.seoTitle
      : `${post.title}${suffix}`;
  return {
    title,
    description: post.description,
    path: `/blog/${post.slug}`,
    type: "article",
    image: post.image ? { url: absolute(post.image.src), alt: post.image.alt } : undefined,
    published: post.date,
    modified: post.updated,
    rss: true,
    jsonLd: [
      blogPostingLd(post),
      breadcrumbLd([
        { name: "Home", path: "/" },
        { name: "Blog", path: "/blog" },
        { name: post.title, path: `/blog/${post.slug}` },
      ]),
      ...(post.faq.length > 0 ? [faqLd(post.faq)] : []),
    ],
  };
};
