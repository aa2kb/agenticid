import { CONNECTED } from "./index-row";
import type { IndexRow } from "./index-row";
import type { Scope } from "./scope";
import type { SearchBackend } from "./types";

/** What the asker's current access reaches, within the scope asked for. */
export type Reach = {
  scope: Scope;
  backend: SearchBackend;
  drives: ReadonlySet<string>;
  databases: ReadonlyMap<string, unknown>;
};

/** An index made for the other matcher answers nothing here. */
const isReadable = (row: IndexRow, backend: SearchBackend): boolean =>
  !backend.connected ||
  (row.kind === "records" && backend.records !== undefined) ||
  row.signature.startsWith(CONNECTED);

const isDriveInReach = (row: IndexRow, { scope, drives }: Reach): boolean =>
  scope.drive && drives.has(row.sourceId) && (!scope.driveId || row.sourceId === scope.driveId);

function isTableInReach(row: IndexRow, { scope, databases }: Reach): boolean {
  const [databaseId = "", tableKey = ""] = row.sourceId.split("/");
  return (
    scope.tables &&
    databases.has(databaseId) &&
    (!scope.databaseId || scope.databaseId === databaseId) &&
    (!scope.tableKey || scope.tableKey === tableKey)
  );
}

/** Whether a search may read an index at all. */
export function isInReach(row: IndexRow, reach: Reach): boolean {
  if (!isReadable(row, reach.backend)) return false;
  if (row.kind === "records") return reach.scope.records;
  return row.kind === "drive" ? isDriveInReach(row, reach) : isTableInReach(row, reach);
}
