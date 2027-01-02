import type { MiddlewareHandler } from "hono";

import { keyIdentity } from "../api/key-identity";
import type { ApiEnv } from "../api/route";
import { callerForActor } from "./caller";

/** The key authentication of /v1: the calling agent, acting as itself (a key with agents:write is also a workspace admin). */
export const keyTeamIdentity: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await keyIdentity(c, async () => {
    c.set("caller", callerForActor(c.var.actor));
    await next();
  });
};
