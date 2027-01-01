import type { Drive } from "@/lib/api/operations";

import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

function describeDrive({ name, id, kind, role, owner, storage }: Drive): string {
  return drawCard({
    heading: name,
    fields: [
      ["Id", id],
      ["Kind", kind],
      ["Your role", role],
      ["Owner", owner.name],
      ["Storage", storage],
    ],
  });
}

/** `agenticid drive get`. */
export const driveGet: Command = {
  path: ["drive", "get"],
  summary: "Show one drive you can see, with your role on it",
  example: 'agenticid drive get "My Drive"',
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}", { path });
    showAnswer(context, answer, () => describeDrive(answer.drive));
  },
};
