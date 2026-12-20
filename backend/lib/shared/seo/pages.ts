/** The titles and descriptions of the landing site's own pages . Each is unique; title up to 60 characters, description up to 155. */
import { articles } from "@/lib/articles";
import { findPost, posts } from "@/lib/blog/posts";
import { SITE_URL } from "@/lib/brand";
import { SITE_DESCRIPTION, blogPostSeo, breadcrumbLd, organizationLd, pageHead, publisherLd, softwareApplicationLd, websiteLd, type Head, type JsonLd } from "@/lib/seo/head";

const home = { name: "Home", path: "/" };
/** The first sentence of a text, as a description of up to 155 characters (the whole text when it already fits). */
export const summary = (text: string): string => {
  if (text.length <= 155) return text;
  const first = /^.*?[.!?](?=\s|$)/.exec(text)?.[0];
  if (first && first.length <= 155) return first;
  return `${text.slice(0, 154).replace(/\s+\S*$/, "")}…`;
};

/** Dates the Field notes guides were published (released with the redesign, docs/agentframe-template.md). */
export const NOTES_PUBLISHED = "2026-12-13";

export const landingHead = (): Head =>
  pageHead({
    title: "AgenticID: a work identity for every AI agent",
    description: SITE_DESCRIPTION,
    path: "/",
    rss: true,
    jsonLd: [organizationLd(), websiteLd(), softwareApplicationLd()],
  });

export const aboutHead = (): Head =>
  pageHead({
    title: "About AgenticID",
    description: "AgenticID gives AI agents their own email address, inbox, files, calendar, tasks and databases.",
    path: "/about",
    jsonLd: [breadcrumbLd([home, { name: "About", path: "/about" }])],
  });

export const notesHead = (): Head =>
  pageHead({
    title: "Field notes: short guides for your agents | AgenticID",
    description: "Guides for connecting an agent to its inbox, sharing a database with an agent or team, and tracing an action in Agent Profile.",
    path: "/notes",
    jsonLd: [breadcrumbLd([home, { name: "Field notes", path: "/notes" }])],
  });

export function noteHead(slug: string): Head | null {
  const article = articles.find((item) => item.slug === slug);
  if (!article) return null;
  const path = `/notes/${slug}`;
  const jsonLd: JsonLd[] = [
    {
      "@type": "Article",
      mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE_URL}${path}` },
      headline: article.title,
      description: summary(article.intro),
      image: [article.image],
      datePublished: NOTES_PUBLISHED,
      dateModified: NOTES_PUBLISHED,
      author: { "@type": "Organization", name: "AgenticID", url: SITE_URL },
      publisher: publisherLd(),
    },
    breadcrumbLd([home, { name: "Field notes", path: "/notes" }, { name: article.title, path }]),
  ];
  return pageHead({ title: `${article.title} | AgenticID`, description: summary(article.intro), path, type: "article", published: NOTES_PUBLISHED, modified: NOTES_PUBLISHED, image: { url: article.image, alt: article.alt }, jsonLd });
}

export const blogHead = (): Head =>
  pageHead({
    title: "AgenticID blog: AI agent identity, email and workspaces",
    description: "Articles on giving AI agents their own email address, files, calendar, tasks and databases, and on running agents as part of a team.",
    path: "/blog",
    rss: true,
    jsonLd: [
      {
        "@type": "Blog",
        "@id": `${SITE_URL}/blog#blog`,
        name: "AgenticID blog",
        url: `${SITE_URL}/blog`,
        publisher: publisherLd(),
        blogPost: posts.map((post) => ({ "@type": "BlogPosting", headline: post.title, url: `${SITE_URL}/blog/${post.slug}`, datePublished: post.date })),
      },
      breadcrumbLd([home, { name: "Blog", path: "/blog" }]),
    ],
  });

export const notFoundHead = (): Head => ({ ...pageHead({ title: "Page not found | AgenticID", description: "This page does not exist. Go back to the AgenticID home page.", path: "/", noindex: true }), link: [] });

/**
 * The head of the public page at `path`, built by the same function as its `head()` in pages/: undefined for any
 * other path. Void updates the title, meta tags and links on client navigation but not head scripts, so the site's
 * pages use this to swap in the new page's structured data (JSON-LD) after a link or a back/forward step
 * (console app/components/site/structured-data.ts, issue 307).
 */
export function publicHeadFor(path: string): Head | undefined {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (clean === "/") return landingHead();
  if (clean === "/about") return aboutHead();
  if (clean === "/notes") return notesHead();
  if (clean === "/blog") return blogHead();
  const note = /^\/notes\/([^/]+)$/.exec(clean);
  if (note) return noteHead(decodeURIComponent(note[1])) ?? undefined;
  const post = /^\/blog\/([^/]+)$/.exec(clean);
  const found = post ? findPost(decodeURIComponent(post[1])) : undefined;
  return found ? pageHead(blogPostSeo(found)) : undefined;
}
