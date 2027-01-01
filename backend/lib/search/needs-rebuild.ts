import { CONNECTED } from "./index-row";
import type { IndexRow } from "./index-row";
import { localInstance } from "./local-instance";
import type { SearchBackend } from "./types";

const isBridged = (row: IndexRow): boolean => row.status === "building" || row.status === "pending";

/**
 * Whether an index must be made again before it is read: a local backend forgets its instances on a restart, and an index may
 * have been made for the other matcher (a workspace that joined or left connected search).
 */
export const needsRebuild = (row: IndexRow, backend: SearchBackend): boolean =>
  (backend.has !== undefined && !backend.has(row.instance)) ||
  (isBridged(row) && !localInstance().has(row.instance)) ||
  (backend.connected !== undefined && !row.signature.startsWith(CONNECTED));
