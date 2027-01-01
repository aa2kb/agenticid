import type { ResolvedItem } from "../items/resolve";
import type { Candidate } from "./candidate";
import type { LiveText } from "./current";
import { RECORDS } from "./index-row";
import type { LiveTexts } from "./live-texts";
import { overlaps } from "./overlaps";
import { plainText } from "./plain-text";
import { recordRevision } from "./record-revision";

/** An item as it was just opened for the asker. */
export type OpenedItem = {
  item: ResolvedItem;
  text: string | null;
  rowUpdatedAt: number | undefined;
};

/** A match that rests only on words the item no longer shows is not a match. */
const isLostMatch = (query: string, before: string, now: string): boolean =>
  overlaps(query, before) && !overlaps(query, now);

const isSameTime = (at: number | null, updated: number | undefined): boolean =>
  at === null || at === updated;

/**
 * The index may still hold a field that no longer counts (archived, or not a text field), so a row shows its current text fields.
 * Null when it is archived, has changed or has no searchable fields.
 */
function rowText(
  query: string,
  match: Candidate,
  { text, rowUpdatedAt }: OpenedItem,
): string | null {
  if (!text?.trim() || !isSameTime(match.at, rowUpdatedAt)) return null;
  return isLostMatch(query, plainText(match.text), text) ? null : text;
}

const fileText = (text: string): string =>
  text
    .replaceAll(/<!--\s*page \d+\s*-->/gi, " ")
    .replaceAll(/^#{1,6}\s+/gm, "")
    .trim();

/** A semantic match may share no words with the question. Reject an old version even then. */
async function isLatest({ at, index, key, revision }: Candidate, live: LiveText): Promise<boolean> {
  if (!isSameTime(at, live.updated)) return false;
  if (index.signature !== RECORDS) return true;
  return revision === (await recordRevision(index.instance, key, live));
}

/** A record's text without its first line, the title. */
const withoutFirstLine = (text: string): string =>
  text.includes("\n") ? text.slice(text.indexOf("\n") + 1) : "";

async function recordText(
  query: string,
  match: Candidate,
  live: LiveText | null,
): Promise<string | null> {
  if (!live || !(await isLatest(match, live))) return null;
  if (isLostMatch(query, plainText(match.text), plainText(live.text))) return null;
  return plainText(withoutFirstLine(live.text));
}

/**
 * The text a match may show now, or null when it is no longer a match. A row's text is rebuilt from its current text fields; any
 * other item shows the chunk the index matched, or, for a record of a connected index, its current text.
 */
export async function shownText(
  { query, live }: { query: string; live: LiveTexts },
  match: Candidate,
  opened: OpenedItem,
): Promise<string | null> {
  if (opened.item.kind === "row") return rowText(query, match, opened);
  const current = live.get(match);
  if (current !== undefined) return recordText(query, match, current);
  return match.index.kind === "drive" ? fileText(match.text) : plainText(match.text);
}
