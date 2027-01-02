import { APP_URL } from "../brand";
import { itemPath } from "./item-path";
import type { ItemRef } from "./item-ref";

/** The permanent link of an item, on the app's own address. */
export const itemUrl = (ref: ItemRef | string, origin: string = APP_URL): string =>
  `${origin}${itemPath(ref)}`;
