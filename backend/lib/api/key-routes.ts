/** /v1/agents/{id}/keys and /v1/keys/{id}: thin handlers over backend/lib/keys/. */
import { OpenAPIHono, z } from "@hono/zod-openapi";
import { getAgent } from "../agents/read";
import { requireSelfOrManager } from "../keys/access";
import { issueKey } from "../keys/issue";
import { listKeys } from "../keys/read";
import { revokeKey } from "../keys/revoke";
import { invalidRequest } from "./invalid";
import { json, keyRoute, type ApiEnv } from "./route";
import { apiKey, idParam } from "./schemas";

export const keyRoutes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/agents/{id}/keys",
      summary: "Key metadata of your own agent, or of any agent with agents:write",
      request: { params: idParam },
      responses: { 200: json(z.object({ apiKeys: z.array(apiKey) }), "Newest first; keys themselves are never returned") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      requireSelfOrManager(c.var.actor, id);
      await getAgent(c.var.actor, id);
      return c.json({ apiKeys: await listKeys(c.var.actor, id) }, 200);
    },
  )
  .openapi(
    keyRoute("any key", {
      method: "post",
      path: "/v1/agents/{id}/keys",
      summary: "Issue a key (agents:write), or rotate your own: the calling key stops working",
      request: { params: idParam },
      responses: { 201: json(z.object({ key: z.string(), apiKey }), "The key, shown only in this response") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      requireSelfOrManager(c.var.actor, id);
      return c.json(await issueKey(c.var.actor, id), 201);
    },
  )
  .openapi(
    keyRoute("any key", {
      method: "delete",
      path: "/v1/keys/{id}",
      summary: "Revoke a key for good: your own agent's, or any with agents:write",
      request: { params: idParam },
      responses: { 200: json(z.object({ apiKey }), "The revoked key") },
    }),
    async (c) => c.json({ apiKey: await revokeKey(c.var.actor, c.req.valid("param").id) }, 200),
  );
