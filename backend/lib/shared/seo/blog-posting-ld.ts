import type { BlogPost } from "@/lib/blog/blog-post";
import { PRODUCT_NAME, SITE_URL } from "@/lib/brand";

import { absoluteUrl } from "./absolute-url";
import type { JsonLd } from "./head";
import { OG_IMAGE } from "./og-image";

/** The publisher written in full, because a post's structured data stands alone. */
const PUBLISHER = {
  "@type": "Organization",
  name: PRODUCT_NAME,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` },
};

const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** A blog post: its title, picture, dates, author and length. */
export function blogPostingLd(post: BlogPost): JsonLd {
  const url = `${SITE_URL}/blog/${post.slug}`;
  return {
    "@type": "BlogPosting",
    "@id": `${url}#post`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: post.title,
    description: post.description,
    image: [post.image ? absoluteUrl(post.image.src) : OG_IMAGE.url],
    datePublished: post.date,
    dateModified: post.updated,
    author: { "@type": "Organization", name: post.author, url: SITE_URL },
    publisher: PUBLISHER,
    keywords: post.keywords.join(", "),
    wordCount: countWords(post.body),
    inLanguage: "en",
  };
}
