/** /v1/agents/{id}/keys and /v1/keys/{id}: thin handlers over backend/lib/keys/. */
import { OpenAPIHono, z } from "@hono/zod-openapi";

import { issueKey } from "../keys/issue-key";
import { listKeys } from "../keys/list-keys";
import { requireAdmin } from "../keys/require-admin";
import { revokeKey } from "../keys/revoke-key";
import { principal } from "../workspace/sharing";
import { body } from "./body";
import { invalidRequest } from "./invalid";
import { json } from "./json";
import { keyRoute } from "./key-route";
import { ApiProblemError } from "./problem";
import type { ApiEnv } from "./route";
import { apiKey, idParam, keyInput } from "./schemas";

const ownedKeys = z.object({ apiKeys: z.array(apiKey.extend({ owner: principal })) });
const issuedKey = z.object({ key: z.string(), apiKey });

export const keyRoutes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/keys",
      summary: "Own key metadata, or workspace keys for Admin",
      request: { query: z.object({ agent: z.string().min(1).optional() }) },
      responses: {
        200: json(ownedKeys, "Safe metadata only"),
      },
    }),
    async (c) => c.json({ apiKeys: await listKeys(c.var.actor, c.req.valid("query").agent) }, 200),
  )
  .openapi(
    keyRoute("any key", {
      method: "get",
      path: "/v1/agents/{id}/keys",
      summary: "Key metadata of your own agent, or of any agent as Admin",
      request: { params: idParam },
      responses: {
        200: json(ownedKeys, "Newest first; keys themselves are never returned"),
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      if (id !== c.var.actor.agentId) requireAdmin(c.var.actor);
      return c.json({ apiKeys: await listKeys(c.var.actor, id) }, 200);
    },
  )
  .openapi(
    keyRoute("any key", {
      method: "post",
      path: "/v1/agents/{id}/keys",
      summary:
        "Issue a named key as Admin. A role change affects all keys. Without a body, self issuance rotates the calling key",
      request: { params: idParam, body: { ...body(keyInput), required: false } },
      responses: {
        201: json(issuedKey, "The key, shown only in this response"),
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      requireAdmin(c.var.actor);
      const input = c.req.valid("json");
      if (!input.name && c.req.raw.body) {
        throw new ApiProblemError(
          400,
          "invalid_request",
          "Send a JSON key name or omit the body to rotate",
        );
      }
      c.header("cache-control", "no-store");
      return c.json(await issueKey(c.var.actor, id, input), 201);
    },
  )
  .openapi(
    keyRoute("any key", {
      method: "delete",
      path: "/v1/keys/{id}",
      summary: "Revoke a workspace key permanently (Admin)",
      request: { params: idParam },
      responses: { 200: json(z.object({ apiKey }), "The revoked key") },
    }),
    async (c) => c.json({ apiKey: await revokeKey(c.var.actor, c.req.valid("param").id) }, 200),
  );
