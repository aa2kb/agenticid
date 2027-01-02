import { createMiddleware } from "hono/factory";

import { requireManager } from "../keys/require-manager";
import { keyIdentity } from "./key-identity";
import type { ApiEnv } from "./route";

/** Key authentication for the routes of managers: other keys are refused with 403 before the request body is read. */
export const managerIdentity = createMiddleware<ApiEnv>(async (c, next) =>
  keyIdentity(c, async () => {
    requireManager(c.var.actor);
    await next();
  }),
);
