import { PRODUCT_NAME, SITE_URL } from "@/lib/brand";

import { absoluteUrl } from "./absolute-url";
import type { Head, PageImage, PageSeo } from "./head";
import { jsonLdScript } from "./json-ld-script";
import { OG_IMAGE } from "./og-image";

type Meta = Head["meta"];

const RSS_LINK = {
  rel: "alternate",
  type: "application/rss+xml",
  title: `${PRODUCT_NAME} blog`,
  href: `${SITE_URL}/blog/rss.xml`,
};

const openGraph = (page: PageSeo, image: PageImage): Meta => [
  { property: "og:type", content: page.type ?? "website" },
  { property: "og:site_name", content: PRODUCT_NAME },
  { property: "og:locale", content: "en_US" },
  { property: "og:title", content: page.title },
  { property: "og:description", content: page.description },
  { property: "og:url", content: absoluteUrl(page.path) },
  { property: "og:image", content: image.url },
  { property: "og:image:alt", content: image.alt },
];

const twitter = (page: PageSeo, image: PageImage): Meta => [
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:title", content: page.title },
  { name: "twitter:description", content: page.description },
  { name: "twitter:image", content: image.url },
  { name: "twitter:image:alt", content: image.alt },
];

/** The size of the picture, when both sides are known. */
const imageSize = ({ width = 0, height = 0 }: PageImage): Meta =>
  width > 0 && height > 0
    ? [
        { property: "og:image:width", content: String(width) },
        { property: "og:image:height", content: String(height) },
      ]
    : [];

/** When an article was published and last changed. */
function articleTimes({ type, published, modified }: PageSeo): Meta {
  if (type !== "article") return [];
  return [
    ...(published ? [{ property: "article:published_time", content: published }] : []),
    ...(modified ? [{ property: "article:modified_time", content: modified }] : []),
  ];
}

const robots = ({ noindex = false }: PageSeo): string =>
  noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large";

/** The title, tags and structured data of a public page. */
export function pageHead(page: PageSeo): Head {
  const { title, description, path, image = OG_IMAGE, rss = false, jsonLd = [] } = page;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { name: "robots", content: robots(page) },
      ...openGraph(page, image),
      ...twitter(page, image),
      ...imageSize(image),
      ...articleTimes(page),
    ],
    link: [{ rel: "canonical", href: absoluteUrl(path) }, ...(rss ? [RSS_LINK] : [])],
    script: jsonLd.length > 0 ? [jsonLdScript(jsonLd)] : [],
  };
}
