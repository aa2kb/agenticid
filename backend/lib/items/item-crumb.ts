import { itemPath, refString } from "@/lib/items/refs";
import type { ItemRef } from "@/lib/items/refs";

import type { Crumb } from "./item";

/** The breadcrumb of an item: its name and its page in the console. */
export const itemCrumb = (label: string, ref: ItemRef): Crumb => ({
  label,
  path: itemPath(ref),
  ref: refString(ref),
});
