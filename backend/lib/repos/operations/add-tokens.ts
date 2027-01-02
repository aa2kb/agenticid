import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Mount } from "../../api/mounted-route";
import { createToken } from "../create-token";
import { listTokens } from "../list-tokens";
import { repoParam, tokenParam } from "../request-schemas";
import { revokeToken } from "../revoke-token";
import { createdTokenSchema, tokenInput, tokenSchema } from "../token-schemas";
import { INVALID, repoRoute } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const tokenList = z.object({ tokens: z.array(tokenSchema) });
const revokedSchema = z.object({ id: z.string(), revoked: z.literal(true) });

function addList(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/tokens",
      summary: "Your Git tokens for a repository",
      description: "Only your own. Secrets are never returned.",
      request: { params: repoParam },
      responses: { 200: json(tokenList, "Your tokens") },
    }),
    async (c) => c.json({ tokens: await listTokens(requester(c), c.req.valid("param").id) }, 200),
  );
}

function addCreate(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "post",
      path: "/{id}/tokens",
      summary: "Create a Git token for yourself",
      description:
        "A read token clones, fetches and pulls; a write token also pushes and needs Write access. The `secret` is in this answer only.",
      request: { params: repoParam, body: body(tokenInput) },
      responses: { 201: json(createdTokenSchema, "The token and its secret"), ...INVALID },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await createToken(requester(c), id, c.req.valid("json")), 201);
    },
  );
}

/** The caller's own Git tokens. */
export function addTokens(api: RepoApi, mount: Mount): void {
  addList(api, mount);
  addCreate(api, mount);
  api.openapi(
    repoRoute(mount, {
      method: "delete",
      path: "/{id}/tokens/{tokenId}",
      summary: "Revoke one of your Git tokens",
      request: { params: tokenParam },
      responses: { 200: json(revokedSchema, "Revoked") },
    }),
    async (c) => {
      const { id, tokenId } = c.req.valid("param");
      return c.json(await revokeToken(requester(c), id, tokenId), 200);
    },
  );
}
