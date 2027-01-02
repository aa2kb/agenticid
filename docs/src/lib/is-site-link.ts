/**
 * Pages outside this app but on the same site (the API reference at /docs/api-reference) are plain links: next/link would
 * add the /docs base path a second time.
 */
export const isSiteLink = (href: unknown): href is string =>
  typeof href === "string" && href.startsWith("/docs/");
