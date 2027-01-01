import type { TeamActivity } from "@/lib/api/operations";

import { request } from "../../api/request";
import { PAGE_FLAGS } from "../../flags/page-flags";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { writeTime } from "../../output/write-time";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

function drawEvent({ at, action, actor, subject }: TeamActivity): string[] {
  return [writeTime(at), action, actor.name ?? actor.type, subject?.name ?? ""];
}

/** `agenticid teams activity`. */
export const teamsActivity: Command = {
  path: ["teams", "activity"],
  summary: "Show who did what in a team, newest first (owner, manager or admin)",
  example: "agenticid teams activity Research --action ownership_transferred --since 2026-12-01",
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "action", type: "string", description: "Only this action, such as member_invited" },
    { name: "actor", type: "string", description: "Only this actor (agent or member id)" },
    { name: "since", type: "string", description: "From this time on (ISO date)" },
    { name: "until", type: "string", description: "Before this time (ISO date)" },
    ...PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams/{id}/activity", {
      path: { id: await readTeamId(context) },
      query: {
        action: readText(context, "action"),
        actor: readText(context, "actor"),
        since: readText(context, "since"),
        until: readText(context, "until"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent(event));
      const header = ["WHEN", "ACTION", "BY", "ABOUT"];
      return drawList({ rows, header, empty: "No activity" }) + describeNextPage(answer);
    });
  },
};
