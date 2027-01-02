import type { ItemRef } from "@/lib/items/item-ref";

import type { ItemContext } from "./context";
import type { ResolvedItem } from "./item";
import { openItem } from "./open-item";
import { openRows } from "./open-rows";

/** Opens an item for the asker, or throws the one 404 for missing, hidden and revoked alike. */
export async function resolveItem(ctx: ItemContext, input: ItemRef): Promise<ResolvedItem> {
  const opened = await openItem(ctx, input, async (place) => openRows(ctx, place, [place.rowId]));
  return opened.item;
}
