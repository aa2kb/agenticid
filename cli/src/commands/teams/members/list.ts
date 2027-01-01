import type { TeamMember } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { PAGE_FLAGS } from "../../../flags/page-flags";
import { readPage } from "../../../flags/read-page";
import { readText } from "../../../flags/read-text";
import { describeNextPage } from "../../../output/describe-next-page";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { writeTime } from "../../../output/write-time";
import { readTeamId } from "../../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

function drawMember({ slug, name, role, status, automatic, joinedAt }: TeamMember): string[] {
  return [slug, name, role, status, automatic ? "automatic" : writeTime(joinedAt)];
}

/** `agenticid teams members list`. */
export const teamsMembersList: Command = {
  path: ["teams", "members", "list"],
  summary: "List a team's members and their roles",
  example: "agenticid teams members list Research --q ada",
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "q", type: "string", description: "Name, slug or title contains this text" },
    ...PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams/{id}/members", {
      path: { id: await readTeamId(context) },
      query: { q: readText(context, "q"), ...readPage(context) },
    });
    showAnswer(context, answer, () => {
      const rows = answer.members.map((member) => drawMember(member));
      const header = ["SLUG", "NAME", "ROLE", "STATUS", "JOINED"];
      return drawList({ rows, header, empty: "No members" }) + describeNextPage(answer);
    });
  },
};
