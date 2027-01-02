import { decodeUri } from "../decode-uri";
import { isItemKind } from "./is-item-kind";
import type { ItemKind } from "./item-kinds";
import { ITEM_PATH } from "./item-path";
import type { ItemRef } from "./item-ref";

/** The kinds whose ref has more than one id: a row has its database, its table key and its own id. */
const ID_COUNTS: Readonly<Partial<Record<ItemKind, number>>> = { table: 2, row: 3 };
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

/**
 * Reads a ref string, or a full permanent link (any origin, with `/items/` in front; a link from before the console
 * moved to the root, with `/app/items/`, still reads), and returns it canonical.
 * Returns null for anything that is not a well-formed ref; it never guesses.
 */
export function parseRef(input: string): ItemRef | null {
  const text = input.trim();
  const at = text.indexOf(`${ITEM_PATH}/`);
  const ref = at === -1 ? text : text.slice(at + ITEM_PATH.length + 1);
  const parts = ref
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .split("/");
  const [kind = "", ...ids] = parts.map((part) => decodeUri(part) ?? "");
  if (!isItemKind(kind) || ids.length !== (ID_COUNTS[kind] ?? 1)) return null;
  return ids.every((id) => SEGMENT.test(id)) ? { kind, ids } : null;
}
