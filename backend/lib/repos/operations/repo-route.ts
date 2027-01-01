import type { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { json, routeWith } from "../../api/route";
import type { ApiEnv } from "../../api/route";
import { errorBody } from "../../api/schemas";

export type RepoApi = OpenAPIHono<ApiEnv>;

/** Where the API is mounted: its path prefix, how it knows the caller, and whether its description names the agent key. */
export type Mount = {
  prefix: string;
  identify: MiddlewareHandler<ApiEnv>;
  documented: boolean;
};

export const STORAGE = {
  503: json(
    errorBody,
    "Git storage is not set up or did not answer (`repos_unavailable`, `repo_storage_unavailable`)",
  ),
};
export const INVALID = { 422: json(errorBody, "A value or a name is not valid") };

type Operation = Parameters<typeof routeWith>[2];

/** One operation of the Repositories API. Its `path` starts after `/repos`. */
export const repoRoute = <const R extends Operation>(
  mount: Mount,
  operation: R,
): ReturnType<typeof routeWith<R>> =>
  routeWith(mount.identify, mount.documented, {
    tags: ["Repositories"],
    ...operation,
    path: `${mount.prefix}/repos${operation.path}`,
  });
