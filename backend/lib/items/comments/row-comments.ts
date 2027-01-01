import { timeline } from "../../databases/timeline";
import type { RowPlace } from "../row-place";
import type { StoredComment } from "./item-comment";
import { rowComment } from "./row-comment";

const MAX_READ = 200;

type Reader = Parameters<typeof timeline>[0];

/** The comments in the own timeline of a row's database, read as one agent. */
export async function rowComments(reader: Reader, place: RowPlace): Promise<StoredComment[]> {
  const { databaseId, tableKey, rowId } = place;
  const { entries } = await timeline(reader, databaseId, tableKey, rowId, {
    filter: "comments",
    limit: MAX_READ,
  });
  return entries.flatMap((entry) => (entry.kind === "comment" ? [rowComment(entry)] : []));
}
