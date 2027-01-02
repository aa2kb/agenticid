import type { PageDescription } from "./describe-page";
import { SITE } from "./site";

const publisher = {
  "@type": "Organization",
  name: "AgenticID",
  url: SITE,
  logo: `${SITE}/icon-512.png`,
};

function describeArticle({ title, description, address }: PageDescription): object {
  return {
    "@type": "TechArticle",
    headline: title,
    description,
    url: address,
    mainEntityOfPage: address,
    inLanguage: "en",
    publisher,
  };
}

function describeTrail({ trail }: PageDescription): object {
  const links = [{ name: "AgenticID", url: SITE }, { name: "Docs", url: `${SITE}/docs` }, ...trail];
  const items = links.map(({ name, url }, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: url,
  }));
  return { "@type": "BreadcrumbList", itemListElement: items };
}

/** TechArticle and BreadcrumbList for one docs page, as the text of a JSON-LD script (`<` is escaped). */
export function writeJsonLd(page: PageDescription): string {
  const graph = [describeArticle(page), describeTrail(page)];
  const text = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
  return text.replaceAll("<", String.raw`\u003c`);
}
