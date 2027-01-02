import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Mount } from "../../api/mounted-route";
import { accessInput, accessSchema, accessUpdate } from "../access-schemas";
import { removeAccess } from "../remove-access";
import { accessParam, repoParam } from "../request-schemas";
import { shareRepo } from "../share-repo";
import { updateAccess } from "../update-access";
import { INVALID, repoRoute } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const revokedSchema = z.object({ id: z.string(), revoked: z.literal(true) });
const GRANT = { 200: json(z.object({ grant: accessSchema }), "The grant") };

function addShare(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "post",
      path: "/{id}/access",
      summary: "Give an agent, team or person Read or Write (owner)",
      description:
        "Giving a role to someone who has one changes it. The highest of a caller's grants applies.",
      request: { params: repoParam, body: body(accessInput) },
      responses: { ...GRANT, ...INVALID },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ grant: await shareRepo(requester(c), id, c.req.valid("json")) }, 200);
    },
  );
}

function addUpdate(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "patch",
      path: "/{id}/access/{grantId}",
      summary: "Change a grant between Read and Write (owner)",
      description: "Lowering it revokes the write tokens that no longer fit, at once.",
      request: { params: accessParam, body: body(accessUpdate) },
      responses: { ...GRANT, ...INVALID },
    }),
    async (c) => {
      const { id, grantId } = c.req.valid("param");
      const { role } = c.req.valid("json");
      return c.json(
        { grant: await updateAccess(requester(c), { repoId: id, grantId }, role) },
        200,
      );
    },
  );
}

/** Giving, changing and removing access to a repository. */
export function addGrantChanges(api: RepoApi, mount: Mount): void {
  addShare(api, mount);
  addUpdate(api, mount);
  api.openapi(
    repoRoute(mount, {
      method: "delete",
      path: "/{id}/access/{grantId}",
      summary: "Remove a grant (owner)",
      description:
        "Access from another grant stays. Tokens that no longer fit are revoked at once.",
      request: { params: accessParam },
      responses: { 200: json(revokedSchema, "Removed") },
    }),
    async (c) => {
      const { id, grantId } = c.req.valid("param");
      return c.json(await removeAccess(requester(c), id, grantId), 200);
    },
  );
}
