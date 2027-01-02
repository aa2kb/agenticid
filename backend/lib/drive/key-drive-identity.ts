import type { MiddlewareHandler } from "hono";

import { keyIdentity } from "../api/key-identity";
import type { ApiEnv } from "../api/route";
import { requireDriveSelf } from "../keys/require-drive-self";

/** The key authentication of /v1 plus the drive:self scope. */
export const keyDriveIdentity: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await keyIdentity(c, async () => {
    requireDriveSelf(c.var.actor);
    await next();
  });
};
