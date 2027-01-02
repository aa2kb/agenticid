import type { ItemRef } from "@/lib/items/item-ref";

import { notFound } from "../api/not-found";
import type { ItemContext } from "./context";
import { openItem } from "./open-item";
import type { OpenedItem } from "./open-item";
import { openRows } from "./open-rows";
import type { OpenedRows, ReadRows } from "./open-rows";
import { rowPlace } from "./row-place";
import type { RowPlace } from "./row-place";

/** The rows of the group that live in the same table as `place`. */
function rowIdsBeside(places: readonly RowPlace[], place: RowPlace): string[] {
  return places
    .filter((row) => row.databaseId === place.databaseId && row.tableKey === place.tableKey)
    .map((row) => row.rowId);
}

/**
 * Opens the items of one group and reads the rows of a table together. Created after retrieval and discarded after this group:
 * never reuse pre-search access decisions.
 */
export function resolveGroup(
  ctx: ItemContext,
  refs: readonly ItemRef[],
): (input: ItemRef) => Promise<OpenedItem> {
  const places = refs.filter((ref) => ref.kind === "row").map((ref) => rowPlace(ref));
  const tables = new Map<string, Promise<OpenedRows>>();
  let candidates: ReturnType<ItemContext["candidates"]> | undefined;
  const fresh: ItemContext = { ...ctx, candidates: async () => (candidates ??= ctx.candidates()) };
  const readRows: ReadRows = async (place) => {
    const name = JSON.stringify([place.databaseId, place.tableKey]);
    const known = tables.get(name);
    if (known) return known;
    const rowIds = rowIdsBeside(places, place);
    if (!rowIds.includes(place.rowId)) throw notFound();
    const pending = openRows(fresh, place, rowIds);
    tables.set(name, pending);
    return pending;
  };
  return async (input) => openItem(fresh, input, readRows);
}
