import { ALLOWED_ROOT_ITEMS, ROOT_ITEM_EXCEPTIONS } from "./allowed-root-items.ts";
import { listRootItems } from "./list-root-items.ts";

/** The root items that the standard layout does not list. */
export function findUnexpectedItems(files: readonly string[]): readonly string[] {
  return listRootItems(files).filter(
    (item) => !ALLOWED_ROOT_ITEMS.has(item) && !Object.hasOwn(ROOT_ITEM_EXCEPTIONS, item),
  );
}
