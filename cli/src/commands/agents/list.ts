import type { DirectoryEntry } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import { readTeamFlag } from "../../teams/read-team-flag";
import type { Command } from "../../types";

function drawAgent({ slug, displayName, status, address, title }: DirectoryEntry): string[] {
  return [slug, displayName, status, address ?? "", title];
}

/** `agenticid agents list`. */
export const agentsList: Command = {
  path: ["agents", "list"],
  summary: "List the agents of your workspace, with search, a team filter and pages",
  example: "agenticid agents list --team Research --q ada --limit 10",
  positionals: [],
  flags: [
    { name: "q", type: "string", description: "Name, slug, title or team contains this text" },
    {
      name: "team",
      type: "string",
      description:
        "Only members of this team (id or name); All Agents (tm_all_…) lists every active agent",
    },
    {
      name: "status",
      type: "string",
      description: "active, suspended, deactivated or all (default all)",
    },
    { name: "limit", type: "number", description: "How many (1 to 200, default 100)" },
    { name: "cursor", type: "string", description: "The `next` value of the previous page" },
  ],
  auth: true,
  run: async (context) => {
    const teamId = await readTeamFlag(context);
    const answer = await request(context, "GET /v1/agents", {
      query: {
        q: readText(context, "q"),
        teamId,
        status: readText(context, "status"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.agents.map((agent) => drawAgent(agent));
      const header = ["SLUG", "NAME", "STATUS", "ADDRESS", "TITLE"];
      return drawTable(rows, header) + describeNextPage(answer);
    });
  },
};
