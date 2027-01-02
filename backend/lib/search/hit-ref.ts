import { isItemKind } from "@/lib/items/is-item-kind";
import { itemRef } from "@/lib/items/item-ref";
import type { ItemRef } from "@/lib/items/item-ref";

import type { IndexRow } from "./index-row";
import type { RawHit } from "./types";

const DRIVE_KEY = /^nodes\/([A-Za-z0-9][A-Za-z0-9_-]*)$/;
const RECORD_KEY = /^(task|list|event|message|agent|database)__([A-Za-z0-9][A-Za-z0-9_.-]*)\.md$/;
const ROW_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

function recordRef(key: string): ItemRef | null {
  const [, kind, id] = RECORD_KEY.exec(key) ?? [];
  return kind && id && isItemKind(kind) ? itemRef(kind, id) : null;
}

/** The object's key in the drive's bucket names the file. */
function fileRef(key: string): ItemRef | null {
  const [, id] = DRIVE_KEY.exec(key) ?? [];
  return id ? itemRef("file", id) : null;
}

function rowRef(sourceId: string, key: string): ItemRef | null {
  const [databaseId, tableKey] = sourceId.split("/");
  const id = key.replace(/\.md$/, "");
  return databaseId && tableKey && ROW_ID.test(id)
    ? itemRef("row", databaseId, tableKey, id)
    : null;
}

/** The permanent ref of a match, or null for a key that this index should not hold. */
export function hitRef(index: IndexRow, hit: RawHit): ItemRef | null {
  if (index.kind === "drive") return fileRef(hit.key);
  return index.kind === "records" ? recordRef(hit.key) : rowRef(index.sourceId, hit.key);
}
