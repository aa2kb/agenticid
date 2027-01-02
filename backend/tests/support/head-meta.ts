import type { Head } from "@/lib/seo/head";

/** The content of one meta tag of a page, found by its name or property. */
export const headMeta = (head: Head, key: string): string | undefined =>
  head.meta.find((tag) => tag.name === key || tag.property === key)?.content;
