import type { Team } from "@/lib/api/operations";

import { request } from "../../api/request";
import { isOn } from "../../flags/is-on";
import { PAGE_FLAGS } from "../../flags/page-flags";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

function drawTeam({ id, name, kind, status, role, memberCount }: Team): string[] {
  const state = kind === "all_agents" ? "Automatic" : status;
  return [id, name, state, role ?? "", String(memberCount)];
}

/** `agenticid teams list`. */
export const teamsList: Command = {
  path: ["teams", "list"],
  summary: "List the teams you can see (all of them for a manager key)",
  example: "agenticid teams list --mine --status active",
  positionals: [],
  flags: [
    { name: "q", type: "string", description: "Name or description contains this text" },
    { name: "status", type: "string", description: "active (default), archived or all" },
    { name: "mine", type: "boolean", description: "Only teams you belong to" },
    ...PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams", {
      query: {
        q: readText(context, "q"),
        status: readText(context, "status"),
        mine: isOn(context, "mine") ? "1" : undefined,
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.teams.map((team) => drawTeam(team));
      const header = ["ID", "NAME", "STATUS", "YOUR ROLE", "MEMBERS"];
      return drawList({ rows, header, empty: "No teams" }) + describeNextPage(answer);
    });
  },
};
