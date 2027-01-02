import { rowsForItems } from "../databases/rows";
import { agentSlug } from "./agent-slug";
import type { ItemContext } from "./context";
import type { RowPlace } from "./row-place";
import { viaAgents } from "./via-agents";

export type OpenedRows = Awaited<ReturnType<typeof rowsForItems>> & {
  /** The agent the rows were opened as, for the console link. */
  slug: string | null;
};
export type ReadRows = (place: RowPlace) => Promise<OpenedRows>;

/** Rows of one table, read together as the first agent of the asker that may read the database. */
export async function openRows(
  ctx: ItemContext,
  table: Omit<RowPlace, "rowId">,
  rowIds: string[],
): Promise<OpenedRows> {
  const { value, agentId } = await viaAgents(ctx, async (who) =>
    rowsForItems(who, { databaseId: table.databaseId, table: table.tableKey }, rowIds),
  );
  return { ...value, slug: await agentSlug(ctx.workspaceId, agentId) };
}
