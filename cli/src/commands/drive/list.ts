import type { Drive } from "@/lib/api/operations";

import { request } from "../../api/request";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

const HEADER = ["ID", "NAME", "KIND", "YOUR ROLE", "OWNER", "STORAGE"];

function drawDrive({ id, name, kind, role, owner, storage }: Drive): string[] {
  return [id, name, kind, role, owner.name, storage];
}

/** `agenticid drive list`. */
export const driveList: Command = {
  path: ["drive", "list"],
  summary: "List your drives: My Drive first, then the Shared Drives you own or were given",
  example: "agenticid drive list",
  positionals: [],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives", {});
    showAnswer(context, answer, () =>
      drawTable(
        answer.drives.map((drive) => drawDrive(drive)),
        HEADER,
      ),
    );
  },
};
