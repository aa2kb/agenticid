import type { Mount } from "../../api/mounted-route";
import { json } from "../../api/route";
import { accessListSchema, candidatesSchema } from "../access-schemas";
import { listAccess } from "../list-access";
import { repoParam } from "../request-schemas";
import { shareCandidates } from "../share-candidates";
import { addGrantChanges } from "./add-grant-changes";
import { repoRoute } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

function addList(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/access",
      summary: "Who has access (owner)",
      request: { params: repoParam },
      responses: { 200: json(accessListSchema, "The owner and every grant") },
    }),
    async (c) => c.json(await listAccess(requester(c), c.req.valid("param").id), 200),
  );
}

function addCandidates(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/access/candidates",
      summary: "Agents, teams and people you can share with (owner)",
      request: { params: repoParam },
      responses: { 200: json(candidatesSchema, "Who can be picked") },
    }),
    async (c) => c.json(await shareCandidates(requester(c), c.req.valid("param").id), 200),
  );
}

/** Who may use a repository: seeing it, and changing it. */
export function addSharing(api: RepoApi, mount: Mount): void {
  addList(api, mount);
  addCandidates(api, mount);
  addGrantChanges(api, mount);
}
