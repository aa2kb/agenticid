import type { ItemRef } from "@/lib/items/item-ref";

import { isMissing } from "../items/is-missing";
import type { ResolvedItem } from "../items/item";
import type { Candidate } from "./candidate";
import { excerpt } from "./excerpt";
import { literalLookup } from "./literal-lookup";
import type { LiveTexts } from "./live-texts";
import { pagePassage } from "./page-passage";
import type { Scope } from "./scope";
import type { SearchResult } from "./search-page";
import { shownText } from "./shown-text";
import type { OpenedItem } from "./shown-text";

/** What one group of matches is opened with. */
export type Opening = {
  scope: Scope;
  query: string;
  live: LiveTexts;
  resolve: (ref: ItemRef) => Promise<OpenedItem>;
};

/** Null when it was revoked, deleted or never allowed: dropped without a trace. */
async function openItem({ resolve }: Opening, ref: ItemRef): Promise<OpenedItem | null> {
  try {
    return await resolve(ref);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

const isInScope = (item: ResolvedItem, { kinds, inside }: Scope): boolean =>
  (!kinds || kinds.has(item.kind)) &&
  (!inside || item.ref === inside || item.breadcrumbs.some((crumb) => crumb.ref === inside));

/** Check the authorized, current text, never generated index IDs or metadata. */
function holdsLiteral(query: string, title: string, text: string): boolean {
  const literal = literalLookup(query) ?? "";
  return title.toLowerCase().includes(literal) || text.toLowerCase().includes(literal);
}

/** The chunk starts with the item's title (the index reads "title, then content"); the title is shown on its own, so it is not repeated. */
function withoutTitle(text: string, title: string): string {
  return text.toLowerCase().startsWith(title.toLowerCase())
    ? text.slice(title.length).trim()
    : text;
}

function snippet(
  query: string,
  match: Candidate,
  { item, text }: { item: ResolvedItem; text: string },
): string {
  if (match.pages) return pagePassage(match.pages, match.text, query);
  return excerpt(item.kind === "row" ? text : withoutTitle(text, item.title), query);
}

/** One match, opened again for the asker with the same access check as its permanent link. Null when it may not be shown. */
export async function openCandidate(
  opening: Opening,
  match: Candidate,
): Promise<SearchResult | null> {
  const { scope, query } = opening;
  const opened = await openItem(opening, match.ref);
  if (!opened || !isInScope(opened.item, scope)) return null;
  const { item } = opened;
  const text = await shownText(opening, match, opened);
  if (text === null) return null;
  if (match.index.kind !== "drive" && !holdsLiteral(query, item.title, text)) return null;
  return {
    ref: item.ref,
    kind: item.kind,
    typeLabel: item.typeLabel,
    title: item.title,
    snippet: snippet(query, match, { item, text }),
    path: item.breadcrumbs.slice(0, -1).map(({ label, ref, path }) => ({ label, ref, path })),
    date: match.at !== null && match.at !== 0 ? new Date(match.at).toISOString() : null,
    url: item.url,
    link: item.path,
  };
}
