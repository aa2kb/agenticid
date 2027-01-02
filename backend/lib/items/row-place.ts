import type { ItemRef } from "@/lib/items/item-ref";

export type RowPlace = { databaseId: string; tableKey: string; rowId: string };

/** The ids of a row's ref by name. */
export function rowPlace({ ids: [databaseId = "", tableKey = "", rowId = ""] }: ItemRef): RowPlace {
  return { databaseId, tableKey, rowId };
}
