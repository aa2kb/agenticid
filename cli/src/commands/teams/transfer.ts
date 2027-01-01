import { request } from "../../api/request";
import { YES_FLAG } from "../../flags/confirm-action";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { AGENT_ARGUMENT, TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams transfer`. */
export const teamsTransfer: Command = {
  path: ["teams", "transfer"],
  summary: "Give a team to another active agent; you become a plain member (owner or admin)",
  example: "agenticid teams transfer Research ada --yes",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    if (!isOn(context, "yes")) {
      throw usageError(
        "Transferring a team makes you a plain member. Run it again with --yes to confirm",
      );
    }
    const answer = await request(context, "POST /v1/teams/{id}/transfer", {
      path: { id: await readTeamId(context) },
      body: { agentId: readArgument(context, 1) },
    });
    const { name, owner } = answer.team;
    showAnswer(context, answer, () => `${name} is now owned by ${owner?.name ?? "no one"}\n`);
  },
};
