import { can } from "../../drive/access";
import { driveInfo } from "../../drive/drive-info";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { queryText } from "../query-text";
import { utcMinute } from "../utc-minute";
import { viaAgents } from "../via-agents";

/** A drive, opened as the first agent of the asker that may read it. */
export async function driveItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const { value: drive, agentId } = await viaAgents(ctx, async (who) => driveInfo(who, id));
  const agent = await agentSlug(ctx.workspaceId, agentId);
  return {
    title: drive.name,
    subtitle: drive.kind === "private" ? "Private drive" : "Shared drive",
    area: "drive",
    nativePath: `/drive${queryText({ agent })}`,
    parent: AREA_CRUMBS.drive,
    breadcrumbs: [AREA_CRUMBS.drive],
    details: [
      { label: "Your role", value: drive.role },
      { label: "Owner", value: drive.owner.name },
      { label: "Created", value: utcMinute(drive.createdAt) },
    ],
    chips: [{ label: "drive", value: drive.name }],
    comment: can.write(drive.role),
  };
}
