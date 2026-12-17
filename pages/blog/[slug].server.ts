import { defineHandler, defineHead, type InferProps } from "void";
import { findPost } from "@/lib/blog/posts";
import { blogPostSeo, pageHead } from "@/lib/seo/head";
import { notFoundHead } from "@/lib/seo/pages";

export type Props = InferProps<typeof loader>;

/** An unknown post is a real 404 (the page then shows the not-found page), never an empty 200. */
export const loader = defineHandler((c) => {
  const slug = c.req.param("slug") ?? "";
  return findPost(slug) ? { slug } : c.notFound();
});

export const head = defineHead<Props>((_c, { slug }) => {
  const post = findPost(slug);
  return post ? pageHead(blogPostSeo(post)) : notFoundHead();
});
