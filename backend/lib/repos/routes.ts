/**
 * The Repositories API, written once and mounted twice: /v1/repos… for agent keys and /api/repos… for the console (the
 * signed-in person, acting as themself). Both call the same services, so both enforce the same permissions. Every
 * operation has a command in the `agenticid` CLI.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { keyIdentity } from "../api/key-identity";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addActivity } from "./operations/add-activity";
import { addCommits } from "./operations/add-commits";
import { addFiles } from "./operations/add-files";
import { addRepositories } from "./operations/add-repositories";
import { addSharing } from "./operations/add-sharing";
import { addTokens } from "./operations/add-tokens";

export const keyRepoIdentity: Mount["identify"] = keyIdentity;

/** The Repositories API under `prefix`, for the callers that `identify` recognises. Its description lists them in this order. */
export function repoRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const api = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
  const mount = { prefix, identify };
  addRepositories(api, mount);
  addFiles(api, mount);
  addCommits(api, mount);
  addSharing(api, mount);
  addTokens(api, mount);
  addActivity(api, mount);
  return api;
}
