import { z } from "@hono/zod-openapi";

import type { Mount } from "../../api/mounted-route";
import { json } from "../../api/route";
import { getCommit } from "../get-commit";
import { listCommits } from "../list-commits";
import { commitParam, commitsQuery, repoParam } from "../request-schemas";
import { commitDetailSchema, commitSchema } from "../schemas";
import { repoRoute, STORAGE } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const commitPage = z.object({
  ref: z.string(),
  commits: z.array(commitSchema),
  next: z.number().nullable(),
});

function addList(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/commits",
      summary: "Commits, newest first (Read)",
      description: "Follows the first parent. Pass `next` as `offset` for the next page.",
      request: { params: repoParam, query: commitsQuery },
      responses: { 200: json(commitPage, "A page of commits"), ...STORAGE },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await listCommits(requester(c), id, c.req.valid("query")), 200);
    },
  );
}

/** Reading the history of a repository. */
export function addCommits(api: RepoApi, mount: Mount): void {
  addList(api, mount);
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/commits/{sha}",
      summary: "One commit (Read)",
      request: { params: commitParam },
      responses: {
        200: json(z.object({ commit: commitDetailSchema }), "The commit and the paths it changed"),
        ...STORAGE,
      },
    }),
    async (c) => {
      const { id, sha } = c.req.valid("param");
      return c.json({ commit: await getCommit(requester(c), id, sha) }, 200);
    },
  );
}
