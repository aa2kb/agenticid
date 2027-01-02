import type { ItemRef } from "@/lib/items/item-ref";

import type { IndexRow } from "./index-row";
import type { PdfRange } from "./section-key";

/** A match that names an item. Nothing here has been checked against the asker's access yet. */
export type Candidate = {
  revision?: string | undefined;
  ref: ItemRef;
  text: string;
  score: number;
  at: number | null;
  index: IndexRow;
  key: string;
  pages?: PdfRange | undefined;
};
