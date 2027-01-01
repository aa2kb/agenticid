import { request } from "../../api/request";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid drive create`. */
export const driveCreate: Command = {
  path: ["drive", "create"],
  summary: "Create a Shared Drive you own",
  example: 'agenticid drive create --name "Research"',
  positionals: [],
  flags: [{ name: "name", type: "string", description: "The drive's name" }],
  auth: true,
  run: async (context) => {
    const body = { name: requireText(context, "name") };
    const answer = await request(context, "POST /v1/drives", { body });
    const { name, id, storage } = answer.drive;
    showAnswer(context, answer, () => `Created ${name} (${id}), storage ${storage}\n`);
  },
};
