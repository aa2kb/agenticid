import { articles } from "@/lib/articles";
import type { BlogPost } from "@/lib/blog/blog-post";
import { NOTES_PUBLISHED } from "@/lib/seo/pages";

export type SitemapEntry = { path: string; lastmod: string };

/** The landing site's own pages, for when the docs build has not written its list (local development). */
const unbuiltPages = (): SitemapEntry[] =>
  ["/", "/about", "/notes", ...articles.map(({ slug }) => `/notes/${slug}`)].map((path) => ({
    path,
    lastmod: NOTES_PUBLISHED,
  }));

/** The blog index, which changes with its latest post, and every post. */
function blogPages(posts: readonly BlogPost[]): SitemapEntry[] {
  let latest = NOTES_PUBLISHED;
  for (const { updated } of posts) if (updated > latest) latest = updated;
  return [
    { path: "/blog", lastmod: latest },
    ...posts.map(({ slug, updated }) => ({ path: `/blog/${slug}`, lastmod: updated })),
  ];
}

/**
 * Every public page: the landing site, the blog and its posts, and the developer docs. `built` is the list the docs build
 * writes (landing site pages and docs pages with the date each last changed in git, public/_sites/pages.json); posts and
 * the blog index come from the posts themselves. Without that file (local development) the landing site's own pages stand in.
 */
export function sitemapEntries(
  built: SitemapEntry[] | null,
  posts: readonly BlogPost[],
): SitemapEntry[] {
  const all = [...(built ?? unbuiltPages()), ...blogPages(posts)];
  return [...new Map(all.map((entry) => [entry.path, entry])).values()];
}
