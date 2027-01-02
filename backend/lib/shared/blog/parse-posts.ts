import type { BlogPost } from "./blog-post";
import { parsePost } from "./parse-post";

const newestFirst = (left: BlogPost, right: BlogPost): number =>
  right.date.localeCompare(left.date) || left.slug.localeCompare(right.slug);

/** The published posts, newest first. Throws when two posts have the same address. */
export function parsePosts(files: Readonly<Record<string, string>>): BlogPost[] {
  const posts = Object.entries(files).map(([file, raw]) => parsePost(file, raw));
  const seen = new Set<string>();
  for (const post of posts) {
    if (seen.has(post.slug)) throw new Error(`Two blog posts have the slug "${post.slug}"`);
    seen.add(post.slug);
  }
  return posts.filter((post) => !post.draft).toSorted(newestFirst);
}
