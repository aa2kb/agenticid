import { clampDescription } from "./clamp-description";
import { getPageAddress } from "./get-page-address";
import { source } from "./source";
import type { GuidePage } from "./source";

/** A page with its full address. */
export type PageLink = { name: string; url: string };

/** What search engines and link previews get to know about a page. */
export type PageDescription = {
  title: string;
  description: string;
  address: string;
  /** Each folder on the way, then the page itself. */
  trail: readonly PageLink[];
};

function listTrail(slugs: readonly string[]): readonly PageLink[] {
  return slugs.map((slug, i) => {
    const path = slugs.slice(0, i + 1);
    const name = source.getPage(path)?.data.title ?? slug;
    return { name, url: getPageAddress(`/${path.join("/")}`) };
  });
}

/** Describes one docs page for search engines and link previews. */
export function describePage({ data, url, slugs }: GuidePage): PageDescription {
  return {
    title: data.title,
    description: clampDescription(data.description ?? ""),
    address: getPageAddress(url),
    trail: listTrail(slugs),
  };
}
