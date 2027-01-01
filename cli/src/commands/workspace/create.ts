import { readArgument } from "../../flags/read-argument";
import { requireText } from "../../flags/require-text";
import { textFlag } from "../../flags/text-flag";
import { writeJson } from "../../output/write-json";
import type { Command } from "../../types";
import { sendAsMember } from "../../workspace/send-as-member";
import { SLUG_ARGUMENT } from "../../workspace/slug-argument";

/** `agenticid workspace create`. */
export const workspaceCreate: Command = {
  path: ["workspace", "create"],
  summary: "Create a workspace as an eligible signed-in member using AGENTICID_SESSION_TOKEN",
  example: 'agenticid workspace create acme-labs --name "Acme Labs"',
  positionals: [SLUG_ARGUMENT],
  flags: [textFlag("name", "Workspace name")],
  run: async (context) => {
    const body = { name: requireText(context, "name"), slug: readArgument(context, 0) };
    const answer = await sendAsMember(context, { method: "POST", path: "/api/workspaces", body });
    context.io.out(writeJson(answer));
  },
};
