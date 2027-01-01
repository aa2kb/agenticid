/**
 * The registry of search indexes (`search_indexes`) and how they come to exist. An index is created
 *  - for a drive, when its first file is stored (an agent's private drive and a shared drive alike) and then reused,
 *  - for the workspace's records (tasks, calendar, mail, agents, databases), on the first search,
 *  - for each table of a database the asker may open, on the first search that reaches it and again when its text columns change.
 * Provisioning never decides access: a search reads only the indexes the asker's current access reaches (engine.ts).
 */
import { readOnly } from "@/server/cutover";

import { searchBackend } from "./backend";
import { findIndex } from "./find-index";
import { heldIndex } from "./held-index";
import { CONNECTED, RECORDS } from "./index-row";
import type { IndexRow, IndexSource } from "./index-row";
import { prepareLocalIndex } from "./prepare-local-index";
import { provisionConnected } from "./provision-connected";
import { provisionLocal } from "./provision-local";
import { provisionRecords } from "./provision-records";

/** The built-in matcher answers for a row that keeps what it says. */
async function answeredLocally(source: IndexSource, row: IndexRow): Promise<IndexRow> {
  await prepareLocalIndex(source.specFor(row.instance));
  return row;
}

const isFilledElsewhere = (row: IndexRow): boolean =>
  row.signature.startsWith(CONNECTED) || row.signature === RECORDS;

/** The registry row for a source (created on first use) with its instance brought in line with the source. Safe to repeat and to race. */
export async function provisionIndex(source: IndexSource): Promise<IndexRow> {
  const row = await findIndex(source);
  // Rebuild an in-memory reader if the process restarted. Do not mutate the registry.
  if (readOnly()) return answeredLocally(source, row ?? heldIndex(source));
  const backend = await searchBackend(source.workspaceId);
  if (source.kind === "records" && backend.records) return provisionRecords(source, row);
  if (backend.connected) return provisionConnected(source, row);
  // A workspace that left connected search keeps its mark until the job has stopped the instance's sync (sync.ts); meanwhile the built-in matcher answers.
  if (row && isFilledElsewhere(row)) return answeredLocally(source, row);
  return provisionLocal(source, row, backend);
}
