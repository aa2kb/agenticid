import { findAgentId } from "../../agents/find-agent-id";
import { request } from "../../api/request";
import { requestUnchecked } from "../../api/request-unchecked";
import { YES_FLAG, confirmAction } from "../../flags/confirm-action";
import { readFilledText } from "../../flags/read-filled-text";
import { showAnswer } from "../../output/show-answer";
import { saveNewKey } from "../../sign-in/save-new-key";
import type { Command } from "../../types";

const ACTIONS = {
  own: "Rotating a key (the current one stops working)",
  other: "Issuing a key for another agent (it is shown once)",
};

/** `agenticid keys rotate`. */
export const keysRotate: Command = {
  path: ["keys", "rotate"],
  summary:
    "Admin: replace the calling key. With --agent (another agent) it adds a key for that agent",
  example: "agenticid keys rotate   (or: agenticid keys rotate --agent billing-bot --yes)",
  positionals: [],
  flags: [
    YES_FLAG,
    {
      name: "agent",
      type: "string",
      description:
        "Issue a key for another agent (needs Admin; its other keys keep working); default is your own agent",
    },
  ],
  auth: true,
  run: async (context) => {
    const me = await request(context, "GET /v1/me", {});
    const other = readFilledText(context, "agent");
    const agent = other === undefined ? me.agent.id : await findAgentId(context, other);
    const isOwn = agent === me.agent.id;
    confirmAction(context, isOwn ? ACTIONS.own : ACTIONS.other);
    const path = { id: agent };
    const answer = await requestUnchecked(context, "POST /v1/agents/{id}/keys", { path });
    const { key, apiKey } = answer;
    // The new key is printed only when it was not saved, so it is never lost and never on screen without need.
    if (!(await saveNewKey(context, { agent, key, isOwn }))) {
      showAnswer(context, answer, () => `New key (shown once): ${key}\n`);
      return;
    }
    const place = `workspace ${context.workspace}${isOwn ? "" : `, agent ${agent}`}`;
    showAnswer(
      context,
      { apiKey, saved: true },
      () => `New key ${apiKey.prefix}… saved to ${place}\n`,
    );
  },
};
