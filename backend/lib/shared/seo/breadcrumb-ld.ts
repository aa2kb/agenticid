import { absoluteUrl } from "./absolute-url";
import type { JsonLd } from "./head";

/** A trail like Home > Blog > Post; the last item is the page itself. */
export const breadcrumbLd = (trail: { name: string; path: string }[]): JsonLd => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map(({ name, path }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name,
    item: absoluteUrl(path),
  })),
});
