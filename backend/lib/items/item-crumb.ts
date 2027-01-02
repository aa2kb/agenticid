import { itemPath } from "@/lib/items/item-path";
import type { ItemRef } from "@/lib/items/item-ref";
import { refString } from "@/lib/items/ref-string";

import type { Crumb } from "./item";

/** The breadcrumb of an item: its name and its page in the console. */
export const itemCrumb = (label: string, ref: ItemRef): Crumb => ({
  label,
  path: itemPath(ref),
  ref: refString(ref),
});
