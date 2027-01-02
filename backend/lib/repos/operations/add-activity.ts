import { z } from "@hono/zod-openapi";

import type { Mount } from "../../api/mounted-route";
import { json } from "../../api/route";
import { repoActivity } from "../activity";
import { activityQuery, repoParam } from "../request-schemas";
import { eventSchema } from "../schemas";
import { repoRoute } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const eventPage = z.object({ events: z.array(eventSchema), next: z.string().nullable() });

/** What happened to a repository. */
export function addActivity(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/activity",
      summary: "What happened to a repository, as far as you may see it",
      request: { params: repoParam, query: activityQuery },
      responses: { 200: json(eventPage, "Newest first") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await repoActivity(requester(c), id, c.req.valid("query")), 200);
    },
  );
}
