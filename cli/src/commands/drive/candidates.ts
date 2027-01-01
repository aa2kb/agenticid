import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { writeAgent } from "../../output/write-agent";
import type { Command } from "../../types";

/** `agenticid drive candidates`. */
export const driveCandidates: Command = {
  path: ["drive", "candidates"],
  summary: "List the agents and teams the owner can share the drive with or hand it to",
  example: "agenticid drive candidates Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}/candidates", { path });
    showAnswer(context, answer, () => {
      const teams = answer.teams.map(({ id, label }) => ["team", id, label]);
      const agents = answer.agents.map((agent) => ["agent", agent.id, writeAgent(agent)]);
      const header = ["TYPE", "ID", "NAME"];
      return drawList({ rows: [...teams, ...agents], header, empty: "Nobody to share with" });
    });
  },
};
