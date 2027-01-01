import { excerpt } from "./excerpt";
import type { PdfRange } from "./section-key";

type Page = { page: number; body: string };

/** The text before the first page mark, and the text of each marked page. */
function markedPages(text: string): { lead: string; pages: Page[] } {
  const markers = [...text.matchAll(/\[\[page (\d+)\]\]/gi)];
  const pages = markers.map((marker, i) => ({
    page: Number(marker[1]),
    body: text.slice(marker.index + marker[0].length, markers[i + 1]?.index).trim(),
  }));
  return { lead: text.slice(0, markers[0]?.index).trim(), pages };
}

/** The marks are trusted only when they count up within the range that was published. */
const areInOrder = (pages: Page[], { first, last }: PdfRange): boolean =>
  pages.every(
    ({ page }, i) => page >= first && page <= last && page > (pages[i - 1]?.page ?? -Infinity),
  );

/** The one page a match is certainly on, when there is one. */
function matchedPage(range: PdfRange, text: string, query: string): Page | undefined {
  const { lead, pages } = markedPages(text);
  if (!areInOrder(pages, range)) return undefined;
  const words = query.toLowerCase();
  const exact = pages.find(({ body }) => body.toLowerCase().includes(words));
  return exact ?? (!lead && pages.length === 1 ? pages[0] : undefined);
}

/** The excerpt of a match in a PDF, after the page it is on, or after the pages it may be on. */
export function pagePassage(range: PdfRange, text: string, query: string): string {
  const match = matchedPage(range, text, query);
  if (match?.body) return `Page ${match.page} · ${excerpt(match.body, query)}`;
  const label =
    range.first === range.last ? `Page ${range.first}` : `Pages ${range.first}–${range.last}`;
  return `${label} · ${excerpt(text.replaceAll(/\[\[page \d+\]\]/gi, " "), query)}`;
}
