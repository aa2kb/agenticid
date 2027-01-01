import { readOnly } from "@/server/cutover";

import type { Opened } from "../databases/access";
import type { ItemContext } from "../items/context";
import { searchBackend } from "./backend";
import { driveReach } from "./drive-reach";
import { ensureRecordsIndex } from "./ensure-records-index";
import { indexRegistry } from "./index-registry";
import type { IndexRow } from "./index-row";
import { isInReach } from "./is-in-reach";
import { prepareTables } from "./prepare-tables";
import type { Scope } from "./scope";
import { unindexedDrives } from "./unindexed-drives";

/** Reads the asker's agents once for all the sources. */
function withSharedCandidates(ctx: ItemContext): ItemContext {
  let candidates: Promise<string[]> | undefined;
  return {
    ...ctx,
    candidates: async () => {
      candidates ??= ctx.candidates();
      return candidates;
    },
  };
}

/** The indexes whose source the asker can currently open, within the scope. Missing ones are made on the way. */
export async function eligibleIndexes(ctx: ItemContext, scope: Scope): Promise<IndexRow[]> {
  const { workspaceId } = ctx;
  const asker = withSharedCandidates(ctx);
  const [databases, records, backend, missing] = await Promise.all([
    scope.tables ? prepareTables(asker, scope.databaseId) : new Map<string, Opened>(),
    scope.records ? ensureRecordsIndex(workspaceId) : undefined,
    searchBackend(workspaceId),
    scope.drive ? unindexedDrives(workspaceId) : [],
  ]);
  const before = await indexRegistry(workspaceId);
  const drives = await driveReach(asker, scope, { backend, registry: before, missing });
  const registry = drives.remade ? await indexRegistry(workspaceId) : before;
  const reach = { scope, backend, drives: drives.openable, databases };
  const eligible = registry.filter((row) => isInReach(row, reach));
  // While nothing may be written, the records index can exist in memory only.
  const isHeldOnly = records && readOnly() && !registry.some((row) => row.kind === "records");
  return isHeldOnly ? [records, ...eligible] : eligible;
}
