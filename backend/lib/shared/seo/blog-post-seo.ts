import type { BlogPost } from "@/lib/blog/blog-post";
import { PRODUCT_NAME } from "@/lib/brand";

import { absoluteUrl } from "./absolute-url";
import { blogPostingLd } from "./blog-posting-ld";
import { breadcrumbLd } from "./breadcrumb-ld";
import { faqLd } from "./faq-ld";
import type { JsonLd, PageSeo } from "./head";

/** The longest title a search result shows in full. */
const TITLE_MAX = 60;

/** The post's own search title, or its title with the site name when that fits. */
function searchTitle({ title, seoTitle }: BlogPost): string {
  const withSite = `${title} | ${PRODUCT_NAME}`;
  return seoTitle !== title || withSite.length > TITLE_MAX ? seoTitle : withSite;
}

const structuredData = (post: BlogPost): JsonLd[] => [
  blogPostingLd(post),
  breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: post.title, path: `/blog/${post.slug}` },
  ]),
  ...(post.faq.length > 0 ? [faqLd(post.faq)] : []),
];

/** What search engines read from a blog post. */
export const blogPostSeo = (post: BlogPost): PageSeo => ({
  title: searchTitle(post),
  description: post.description,
  path: `/blog/${post.slug}`,
  type: "article",
  image: post.image ? { url: absoluteUrl(post.image.src), alt: post.image.alt } : undefined,
  published: post.date,
  modified: post.updated,
  rss: true,
  jsonLd: structuredData(post),
});
