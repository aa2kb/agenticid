import type { DatabaseGrant } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

type Subject = DatabaseGrant["subject"];

/** Writes who has the role: a person with their email, or a workspace with what that means. */
function writeSubject({ type, name, email = "", archived = false }: Subject): string {
  if (type === "user") return email === "" ? name : `${name} <${email}>`;
  if (type === "workspace") return `${name} (every agent and every member)`;
  return archived ? `${name} (archived)` : name;
}

function drawGrant({ id, subject, role }: DatabaseGrant): string[] {
  const type = subject.type === "user" ? "person" : subject.type;
  return [id, type, writeSubject(subject), role];
}

/** `agenticid databases grants list`. */
export const databasesGrantsList: Command = {
  path: ["databases", "grants", "list"],
  summary: "List who can open a database and with which role (Owner)",
  example: "agenticid databases grants list dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/grants", { path });
    showAnswer(context, answer, () => {
      const rows = answer.grants.map((grant) => drawGrant(grant));
      const header = ["ID", "TYPE", "SUBJECT", "ROLE"];
      return drawList({ rows, header, empty: "No grants" });
    });
  },
};
