import type { ItemContext } from "../items/context";
import { logFailure } from "../log-failure";
import { ensureDriveIndex } from "./ensure-drive-index";
import type { IndexRow } from "./index-row";
import { needsRebuild } from "./needs-rebuild";
import { openableDrives } from "./openable-drives";
import type { Scope } from "./scope";
import type { SearchBackend } from "./types";

/** What is known about the drives of a workspace before a search looks at who asks. */
type DriveIndexes = {
  backend: SearchBackend;
  registry: readonly IndexRow[];
  /** A drive can hold files and have no index: they were stored before search existed, or preparing the index failed at upload. */
  missing: readonly string[];
};

/**
 * The drives of the scope that the asker may open now. An index that is missing, forgotten by a local backend or made for the
 * other matcher is made again first; `remade` says that the registry has to be read again.
 */
export async function driveReach(
  ctx: ItemContext,
  scope: Scope,
  { backend, registry, missing }: DriveIndexes,
): Promise<{ openable: ReadonlySet<string>; remade: boolean }> {
  if (!scope.drive) return { openable: new Set(), remade: false };
  const inScope = (driveId: string): boolean => !scope.driveId || driveId === scope.driveId;
  const rows = registry.filter((row) => row.kind === "drive" && inScope(row.sourceId));
  const unindexed = missing.filter((driveId) => inScope(driveId));
  const openable = await openableDrives(ctx, [...rows.map((row) => row.sourceId), ...unindexed]);
  const stale = rows.filter((row) => needsRebuild(row, backend)).map((row) => row.sourceId);
  const wanted = [...stale, ...unindexed].filter((driveId) => openable.has(driveId));
  for (const driveId of wanted) {
    await ensureDriveIndex(ctx.workspaceId, driveId).catch(
      logFailure("Search index for a drive was not prepared", "error"),
    );
  }
  return { openable, remade: wanted.length > 0 };
}
