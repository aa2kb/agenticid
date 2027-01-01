import type { Opened } from "../databases/access";
import type { ItemContext } from "../items/context";
import { logFailure } from "../log-failure";
import { ensureTableIndexes } from "./ensure-table-indexes";
import { inChunks } from "./in-chunks";
import { openableDatabases } from "./openable-databases";

/** Customer catalogs are independent network reads. Leave capacity for the other sources. */
const AT_ONCE = 4;
const notPrepared = logFailure("Search could not prepare a database's indexes", "error");

/** The databases the asker may open now, with the indexes of their tables brought up to date. */
export async function prepareTables(ctx: ItemContext, only?: string): Promise<Map<string, Opened>> {
  const opened = await openableDatabases(ctx, only);
  for (const group of inChunks([...opened.values()], AT_ONCE)) {
    await Promise.all(group.map(async (one) => ensureTableIndexes(one).catch(notPrepared)));
  }
  return opened;
}
