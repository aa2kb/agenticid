/**
 * The blog's posts . Each post is one Markdown file in `backend/lib/shared/blog/posts/` with YAML front matter;
 * the files are read at build time, so the pages, the sitemap and the RSS feed all come from the same list.
 */
import type { BlogPost } from "./blog-post";
import { parsePosts } from "./parse-posts";

const files = import.meta.glob<string>("./posts/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

export const posts: readonly BlogPost[] = parsePosts(files);
