import type { Team } from "@/lib/api/operations";

import { drawCard } from "../output/draw-card";
import { writeAgent } from "../output/write-agent";

/** Describes one team for a person. */
export function describeTeam(team: Team): string {
  return drawCard({
    heading: `${team.name}${team.kind === "all_agents" ? " (Automatic, Default)" : ""}`,
    fields: [
      ["Id", team.id],
      ["Status", team.status],
      ["Owner", writeAgent(team.owner)],
      ["Members", team.memberCount],
      ["Your role", team.role ?? "none"],
    ],
    text: team.description,
  });
}
