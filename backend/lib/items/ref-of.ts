import type { ItemRef } from "@/lib/items/item-ref";
import { parseRef } from "@/lib/items/parse-ref";

import { ApiProblemError } from "../api/problem";

/** A ref or a permanent link as a ref, or a 400 that says what a ref looks like. */
export function refOf(text: string): ItemRef {
  const ref = parseRef(text);
  if (ref) return ref;
  throw new ApiProblemError(
    400,
    "invalid_ref",
    "Not an item reference. Use kind/id, such as task/tk_… or row/<database>/<table>/<row>, or the item's permanent link",
  );
}
