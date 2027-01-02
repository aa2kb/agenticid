import type { MiddlewareHandler } from "hono";

import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { ConsoleCaller } from "./console-caller";

/** The identity of the console's mounts: the person the console's handler signed in; 401 without one. */
export const consoleIdentity: MiddlewareHandler<ApiEnv> = async (c, next) => {
  if (!(c.env instanceof ConsoleCaller)) {
    throw new ApiProblemError(401, "unauthorized", "Sign in required");
  }
  c.set("caller", c.env.caller);
  await next();
};
