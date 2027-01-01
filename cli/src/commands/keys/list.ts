import type { ApiKey } from "@/lib/api/operations";

import { findAgentId } from "../../agents/find-agent-id";
import type { OperationAnswer } from "../../api/operation-input";
import { request } from "../../api/request";
import { readFilledText } from "../../flags/read-filled-text";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import { writeTime } from "../../output/write-time";
import type { Command, Context } from "../../types";

function writeUse({ revokedAt, lastUsedAt }: ApiKey): string {
  if (revokedAt !== null) return "revoked";
  return lastUsedAt === null ? "never used" : `used ${writeTime(lastUsedAt)}`;
}

function drawKey(key: ApiKey): string[] {
  const { id, name, agentId, prefix, scopes, createdAt } = key;
  const created = writeTime(createdAt);
  return [id, name, agentId, `${prefix}…`, scopes.join(" "), created, writeUse(key)];
}

async function readKeys(context: Context): Promise<OperationAnswer<"GET /v1/keys">> {
  const agent = readFilledText(context, "agent");
  if (agent === undefined) return request(context, "GET /v1/keys", {});
  const path = { id: await findAgentId(context, agent) };
  return request(context, "GET /v1/agents/{id}/keys", { path });
}

/** `agenticid keys list`. */
export const keysList: Command = {
  path: ["keys", "list"],
  summary: "List key metadata for yourself or, as Admin, the workspace",
  example: "agenticid keys list",
  positionals: [],
  flags: [
    { name: "agent", type: "string", description: "Filter by agent (another requires Admin)" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await readKeys(context);
    showAnswer(context, answer, () =>
      drawTable(
        answer.apiKeys.map((key) => drawKey(key)),
        ["ID", "NAME", "AGENT", "PREFIX", "SCOPES", "CREATED", "STATE"],
      ),
    );
  },
};
