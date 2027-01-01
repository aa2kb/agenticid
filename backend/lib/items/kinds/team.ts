import { getTeam } from "../../teams/get-team";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { utcMinute } from "../utc-minute";

/** A team the asker may open. */
export async function teamItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const team = await getTeam(ctx.caller, id);
  return {
    title: team.name,
    subtitle: team.description || "Team",
    area: "org-chart",
    nativePath: "/org-chart",
    parent: AREA_CRUMBS["org-chart"],
    breadcrumbs: [AREA_CRUMBS["org-chart"]],
    details: [
      { label: "Members", value: String(team.memberCount) },
      ...(team.owner ? [{ label: "Owner", value: team.owner.name }] : []),
      { label: "Status", value: team.status },
      { label: "Created", value: utcMinute(team.createdAt) },
    ],
    chips: [{ label: "team", value: team.name }],
    comment: true,
  };
}
