import { addresses } from "../addresses.ts";
import { description } from "./description.ts";

const { docs, product } = addresses;

const publisher = {
  "@type": "Organization",
  name: "AgenticID",
  url: product,
  logo: `${product}/icon-512.png`,
} as const;

const breadcrumbs = (url: string): readonly object[] =>
  [
    { name: "AgenticID", item: product },
    { name: "Docs", item: `${product}${docs}` },
    { name: "API reference", item: url },
  ].map((crumb, index) => ({ "@type": "ListItem", position: index + 1, ...crumb }));

/** The page as an article and its place in the site, as JSON that is safe inside a script tag. */
export function structuredData(url: string): string {
  const article = {
    "@type": "TechArticle",
    headline: "AgenticID API reference",
    description,
    url,
    mainEntityOfPage: url,
    inLanguage: "en",
    publisher,
  };
  const trail = { "@type": "BreadcrumbList", itemListElement: breadcrumbs(url) };
  const graph = { "@context": "https://schema.org", "@graph": [article, trail] };
  return JSON.stringify(graph).replaceAll("<", String.raw`\u003c`);
}
