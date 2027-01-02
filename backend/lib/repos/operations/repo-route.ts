import type { OpenAPIHono } from "@hono/zod-openapi";

import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import { json } from "../../api/route";
import type { ApiEnv } from "../../api/route";
import { errorBody } from "../../api/schemas";

export type RepoApi = OpenAPIHono<ApiEnv>;

export const STORAGE = {
  503: json(
    errorBody,
    "Git storage is not set up or did not answer (`repos_unavailable`, `repo_storage_unavailable`)",
  ),
};
export const INVALID = { 422: json(errorBody, "A value or a name is not valid") };

type Operation = Parameters<typeof mountedRoute>[1];

/** One operation of the Repositories API. Its `path` starts after `/repos`. */
export const repoRoute = <const R extends Operation>(
  mount: Mount,
  operation: R,
): ReturnType<typeof mountedRoute<R>> =>
  mountedRoute(mount, {
    tags: ["Repositories"],
    ...operation,
    path: `/repos${operation.path}`,
  });
