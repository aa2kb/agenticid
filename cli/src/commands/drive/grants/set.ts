import { request } from "../../../api/request";
import { DRIVE_ARGUMENT } from "../../../drive/drive-arguments";
import { readDriveId } from "../../../drive/read-drive-id";
import { readFilledText } from "../../../flags/read-filled-text";
import { requireText } from "../../../flags/require-text";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { readSubject } from "../../../teams/read-subject";
import type { Command, Context } from "../../../types";

const WHO = "Give exactly one of --agent or --team";

function checkSubject(context: Context): void {
  const given = ["agent", "team"].filter((name) => readFilledText(context, name) !== undefined);
  if (given.length !== 1) throw usageError(WHO);
}

function readRole(context: Context): string {
  const role = requireText(context, "role");
  if (role === "viewer" || role === "editor") return role;
  throw usageError("--role is viewer or editor");
}

/** `agenticid drive grants set`. */
export const driveGrantsSet: Command = {
  path: ["drive", "grants", "set"],
  summary: "Give an agent or an agent team access, or change its role (owner)",
  example: "agenticid drive grants set Research --agent ada --role editor",
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "The agent: an id, slug or address" },
    { name: "team", type: "string", description: "The agent team: an id or its exact name" },
    { name: "role", type: "string", description: "viewer or editor" },
  ],
  auth: true,
  run: async (context) => {
    checkSubject(context);
    const role = readRole(context);
    const subject = await readSubject(context);
    if (!subject) throw usageError(WHO);
    const answer = await request(context, "PUT /v1/drives/{id}/grants", {
      path: { id: await readDriveId(context) },
      body: { ...subject, role },
    });
    const { grant } = answer;
    showAnswer(context, answer, () => `${grant.subject.name} is now ${grant.role} (${grant.id})\n`);
  },
};
