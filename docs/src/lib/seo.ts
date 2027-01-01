import type { Metadata } from "next";

/** The tags search engines and link previews read, for one docs page . */
const SITE = "https://agenticid.cloud";
const IMAGE = {
  url: `${SITE}/og/agenticid.png`,
  width: 1200,
  height: 630,
  alt: "AgenticID: a work identity for every AI agent",
};

/** The page's address on the apex: the docs are served under /docs and the page url is relative to it. */
export const pageUrl = (url: string): string => `${SITE}/docs${url === "/" ? "" : url}`;

/** A description search engines show whole: at most 145 characters (room for HTML escapes), cut at a word end. */
export function clampDescription(text: string, max = 145): string {
  const flat = text.replaceAll(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 60)).replace(/[\s,;:.-]+$/, "")}…`;
}

export function pageMetadata(title: string, rawDescription: string, url: string): Metadata {
  const description = clampDescription(rawDescription);
  const canonical = pageUrl(url);
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      siteName: "AgenticID",
      locale: "en_US",
      title: `${title} | AgenticID Docs`,
      description,
      url: canonical,
      images: [IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | AgenticID Docs`,
      description,
      images: [IMAGE.url],
    },
  };
}

/** TechArticle and BreadcrumbList for one docs page, as the text of a JSON-LD script (`<` is escaped). */
export function pageJsonLd(
  title: string,
  rawDescription: string,
  url: string,
  trail: { name: string; url: string }[],
): string {
  const description = clampDescription(rawDescription);
  const publisher = {
    "@type": "Organization",
    name: "AgenticID",
    url: SITE,
    logo: `${SITE}/icon-512.png`,
  };
  const crumbs = [
    { name: "AgenticID", url: SITE },
    { name: "Docs", url: `${SITE}/docs` },
    ...trail.map((t) => ({ name: t.name, url: pageUrl(t.url) })),
  ];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        headline: title,
        description,
        url: pageUrl(url),
        mainEntityOfPage: pageUrl(url),
        inLanguage: "en",
        publisher,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: c.name,
          item: c.url,
        })),
      },
    ],
  }).replaceAll("<", String.raw`\u003c`);
}
