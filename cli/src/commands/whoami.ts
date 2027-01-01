import { request } from "../api/request";
import { drawCard } from "../output/draw-card";
import { showAnswer } from "../output/show-answer";
import { describeKey } from "../sign-in/describe-key";
import type { Command } from "../types";

/** `agenticid whoami`. */
export const whoamiCommand: Command = {
  path: ["whoami"],
  summary: "Show the agent this key belongs to",
  example: "agenticid whoami --json",
  positionals: [],
  flags: [],
  auth: true,
  run: async (context) => {
    const { workspace, apiUrl, keySource } = context;
    const me = await request(context, "GET /v1/me", {});
    const answer = { ...me, workspace, agentKey: context.agent, apiUrl, keySource };
    const { displayName, address, id, role, status } = me.agent;
    showAnswer(context, answer, () =>
      drawCard({
        heading: `${displayName} <${address ?? ""}>`,
        fields: [
          ["Id", id],
          ["Role", role],
          ["Status", status],
          ["Scopes", me.scopes.join(" ")],
          ["Workspace", `${workspace} (${describeKey(context)})`],
          ["API", apiUrl],
        ],
      }),
    );
  },
};
