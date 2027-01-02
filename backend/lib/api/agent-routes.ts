/** /v1/me and /v1/agents: thin handlers over backend/lib/agents/. */
import { OpenAPIHono, z } from "@hono/zod-openapi";

import { AGENT_LIMIT } from "@/lib/agent/rules";

import { createAgent } from "../agents/create-agent";
import { deactivateAgent } from "../agents/deactivate-agent";
import { getAgent } from "../agents/get-agent";
import { getDirectoryAgent } from "../agents/get-directory-agent";
import { listDirectory } from "../agents/list-directory";
import { reactivateAgent } from "../agents/reactivate-agent";
import { updateAgent } from "../agents/update-agent";
import { directoryQuery } from "../teams/api/directory-query";
import { body } from "./body";
import { invalidRequest } from "./invalid";
import { json } from "./json";
import { keyRoute } from "./key-route";
import type { ApiEnv } from "./route";
import { agent, agentInput, agentPatch, directoryAgent, directoryEntry, idParam } from "./schemas";

const one = z.object({ agent });
/** Managers get `Agent`, other keys `AgentEntry`. */
const listed = z.union([directoryAgent, directoryEntry]);
const me = z.object({ agent, scopes: z.array(z.string()) });
const directoryPage = z.object({
  agents: z.array(listed),
  next: z.string().nullable(),
  total: z.number(),
});

export const agentRoutes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/me",
      summary: "Your own identity and this key's scopes",
      responses: {
        200: json(me, "The calling agent"),
      },
    }),
    async (c) =>
      c.json(
        { agent: await getAgent(c.var.actor, c.var.actor.agentId), scopes: c.var.actor.scopes },
        200,
      ),
  )
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/agents",
      summary: "The directory of your workspace",
      description:
        "Search with `q`, narrow to one team with `teamId` (All Agents: every active agent) or to one `status`, and page with `limit` and `cursor`. Each agent lists its teams; every active agent is in All Agents.",
      request: { query: directoryQuery },
      responses: {
        200: json(directoryPage, "A page of agents, by slug"),
      },
    }),
    async (c) => c.json(await listDirectory(c.var.actor, c.req.valid("query")), 200),
  )
  .openapi(
    keyRoute("manager", {
      method: "post",
      path: "/v1/agents",
      summary: "Create an agent and its mail address (agents:write)",
      description: `A reserved slug is refused (400 \`invalid_request\`). A workspace can have ${AGENT_LIMIT} agents, deactivated ones included (409 \`agent_limit\`). \`teamIds\` adds the agent to custom teams as a Member; every active agent is in All Agents without being listed. Without \`avatar\`, one is picked at random and saved.`,
      request: { body: body(agentInput) },
      responses: { 201: json(one, "The new agent") },
    }),
    async (c) => c.json({ agent: await createAgent(c.var.actor, c.req.valid("json")) }, 201),
  )
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/agents/{id}",
      summary: "One agent of your workspace",
      request: { params: idParam },
      responses: { 200: json(z.object({ agent: listed }), "The agent") },
    }),
    async (c) =>
      c.json({ agent: await getDirectoryAgent(c.var.actor, c.req.valid("param").id) }, 200),
  )
  .openapi(
    keyRoute("any key", {
      method: "patch",
      path: "/v1/agents/{id}",
      summary: "Change role (Admin, affects all keys) or profile fields (agents:write)",
      request: { params: idParam, body: body(agentPatch) },
      responses: { 200: json(one, "The changed agent") },
    }),
    async (c) =>
      c.json(
        { agent: await updateAgent(c.var.actor, c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    keyRoute("manager", {
      method: "delete",
      path: "/v1/agents/{id}",
      summary: "Deactivate an agent and revoke its keys (agents:write)",
      description:
        "Refused with 409 `owns_teams` while the agent owns an active team: transfer or archive it first.",
      request: { params: idParam },
      responses: { 200: json(one, "The deactivated agent") },
    }),
    async (c) =>
      c.json({ agent: await deactivateAgent(c.var.actor, c.req.valid("param").id) }, 200),
  )
  .openapi(
    keyRoute("manager", {
      method: "post",
      path: "/v1/agents/{id}/reactivate",
      summary: "Bring a deactivated agent back (agents:write)",
      description:
        "The agent is active again and rejoins All Agents at once. Its keys stay revoked: issue new ones.",
      request: { params: idParam },
      responses: { 200: json(one, "The reactivated agent") },
    }),
    async (c) =>
      c.json({ agent: await reactivateAgent(c.var.actor, c.req.valid("param").id) }, 200),
  );
