import type { ItemRef } from "@/lib/items/item-ref";
import { parseRef } from "@/lib/items/parse-ref";

import { notFound } from "../../api/not-found";
import type { ItemContext } from "../context";
import type { ResolvedItem } from "../item";
import { resolveItem } from "../resolve";

/** Opens the item a discussion belongs to, with the ref its comments are stored under. */
export async function canonicalItem(
  ctx: ItemContext,
  input: ItemRef,
): Promise<{ item: ResolvedItem; ref: ItemRef }> {
  const item = await resolveItem(ctx, input);
  const ref = parseRef(item.ref);
  if (!ref) throw notFound();
  return { item, ref };
}
