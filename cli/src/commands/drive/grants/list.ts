import type { DriveGrant } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { DRIVE_ARGUMENT } from "../../../drive/drive-arguments";
import { readDriveId } from "../../../drive/read-drive-id";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

const HEADER = ["ID", "TYPE", "SUBJECT", "ROLE"];

function drawGrant({ id, subject, role }: DriveGrant): string[] {
  const note = subject.archived === true ? " (archived)" : "";
  return [id, subject.type, `${subject.name}${note}`, role];
}

/** `agenticid drive grants list`. */
export const driveGrantsList: Command = {
  path: ["drive", "grants", "list"],
  summary: "Show who has access to a Shared Drive (owner)",
  example: "agenticid drive grants list Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}/grants", { path });
    showAnswer(context, answer, () => {
      const rows = answer.grants.map((grant) => drawGrant(grant));
      const list = drawList({ rows, header: HEADER, empty: "No grants" });
      return `Owner  ${answer.owner.name}\n${list}`;
    });
  },
};
