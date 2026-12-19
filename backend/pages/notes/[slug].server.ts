import { defineHandler, defineHead, type InferProps } from "void";
import { articles } from "@/lib/articles";
import { noteHead } from "@/lib/seo/pages";

export type Props = InferProps<typeof loader>;

/** An unknown guide is a real 404 (the page then shows the not-found page), never an empty 200. */
export const loader = defineHandler((c) => {
  const slug = c.req.param("slug") ?? "";
  return articles.some((article) => article.slug === slug) ? { slug } : c.notFound();
});

export const head = defineHead<Props>((_c, { slug }) => noteHead(slug) ?? { title: "Page not found | AgenticID", meta: [{ name: "robots", content: "noindex, nofollow" }] });
