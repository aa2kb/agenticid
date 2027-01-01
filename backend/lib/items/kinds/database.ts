import { can } from "../../databases/access";
import { databaseInfo } from "../../databases/database-info";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { queryText } from "../query-text";
import { utcMinute } from "../utc-minute";
import { viaAgents } from "../via-agents";

type Info = Awaited<ReturnType<typeof databaseInfo>>;

const scopeLine = ({ scope }: Info): string =>
  scope.type === "team" ? `Team database · ${scope.teamName ?? ""}`.trim() : "Personal database";

/** A database, opened as the first agent of the asker that may read it. */
export async function databaseItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const { value: info, agentId } = await viaAgents(ctx, async (who) => databaseInfo(who, id));
  const slug = await agentSlug(ctx.workspaceId, agentId);
  const scope = info.scope.type === "team" ? `Team: ${info.scope.teamName ?? ""}` : "Personal";
  return {
    title: info.name,
    subtitle: info.description || scopeLine(info),
    area: "databases",
    nativePath: `/databases${queryText({ agent: slug, database: info.id })}`,
    parent: AREA_CRUMBS.databases,
    breadcrumbs: [AREA_CRUMBS.databases],
    details: [
      { label: "Your role", value: info.role },
      { label: "Scope", value: scope },
      { label: "Storage", value: info.storage },
      { label: "Created by", value: info.creator.name },
      { label: "Created", value: utcMinute(info.createdAt) },
    ],
    chips: [{ label: "database", value: info.name }],
    comment: can.comment(info.role),
  };
}
