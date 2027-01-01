import { AGENT_FLAGS } from "../../agents/agent-flags";
import { readProfile } from "../../agents/read-profile";
import { request } from "../../api/request";
import { readList } from "../../flags/read-list";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import { findTeamId } from "../../teams/find-team-id";
import type { Command, Context } from "../../types";

async function readTeamIds(context: Context): Promise<string[] | undefined> {
  const teams = readList(context, "teams");
  const ids = await Promise.all(teams.map(async (team) => findTeamId(context, team)));
  return ids.length > 0 ? ids : undefined;
}

/** `agenticid agents create`. */
export const agentsCreate: Command = {
  path: ["agents", "create"],
  summary: "Create an agent and its mail address (needs a manager key)",
  example:
    'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research',
  positionals: [],
  flags: [
    {
      name: "slug",
      type: "string",
      description: "The address part: <slug>.<workspace>@mail.agenticid.cloud",
    },
    {
      name: "teams",
      type: "list",
      description:
        "Teams to join at creation (ids or names, repeat or separate with commas); every agent is in All Agents anyway. --team is the free-text label",
    },
    ...AGENT_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const teamIds = await readTeamIds(context);
    const names = { slug: requireText(context, "slug"), displayName: requireText(context, "name") };
    const answer = await request(context, "POST /v1/agents", {
      body: { ...(await readProfile(context)), ...names, teamIds },
    });
    const { displayName, address } = answer.agent;
    showAnswer(context, answer, () => `Created ${displayName} <${address ?? ""}>\n`);
  },
};
