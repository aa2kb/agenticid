/**
 * The shared timeline of a row: comments and activity in one list, with counts for All / Comments / Activity. Activity
 * is written by the service in the same D1 transaction as the change and never edited. A comment keeps its author and
 * time; its author edits it, its author or an Owner removes it (the text disappears, an activity entry says who).
 */
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { findRowRef } from "./find-row-ref";
import { openCatalog } from "./open-catalog";
import type { RowTarget } from "./targets";
import { timelinePage } from "./timeline-page";
import type { TimelinePage, TimelineQuery } from "./timeline-page";

/** The comments and the activity of one row, oldest first. Archived rows keep theirs. */
export async function timeline(
  who: Who,
  { databaseId, table, row }: RowTarget,
  query: TimelineQuery = {},
): Promise<TimelinePage> {
  const { catalog, source } = await openCatalog(who, databaseId);
  activeTable(catalog, table);
  const refId = await findRowRef(source, table, row);
  return timelinePage(source, refId, query);
}
