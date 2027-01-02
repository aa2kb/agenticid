import type { ItemRef } from "./item-ref";
import { refString } from "./ref-string";

/** The console address of every item: a full page in the workspace. */
export const ITEM_PATH = "/items";

/** The in-app path (no origin) of an item's full page. */
export const itemPath = (ref: ItemRef | string): string =>
  `${ITEM_PATH}/${typeof ref === "string" ? ref : refString(ref)}`;
