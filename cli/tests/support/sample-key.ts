import type { Answers } from "./create-fake-api";
import { agent, meAnswers } from "./sample-agent";

const key = {
  id: "key_1",
  agentId: "ag_1",
  prefix: "ia_live_abcd",
  scopes: ["mail:self"],
  createdAt: "2026-12-09T10:00:00.000Z",
  lastUsedAt: null,
  revokedAt: null,
};

/** One agent with one key, and every change a manager can make to them. */
export const agentAnswers: Answers = {
  ...meAnswers,
  "GET /v1/agents": { body: { agents: [agent] } },
  "GET /v1/agents/ag_1": { body: { agent } },
  "POST /v1/agents": { status: 201, body: { agent } },
  "PATCH /v1/agents/ag_1": { body: { agent: { ...agent, title: "Boss" } } },
  "DELETE /v1/agents/ag_1": { body: { agent: { ...agent, status: "deactivated" } } },
  "GET /v1/keys": { body: { apiKeys: [key] } },
  "POST /v1/agents/ag_1/keys": { status: 201, body: { key: "ia_live_newsecret", apiKey: key } },
  "DELETE /v1/keys/key_1": { body: { apiKey: { ...key, revokedAt: "2026-12-09T11:00:00.000Z" } } },
};
