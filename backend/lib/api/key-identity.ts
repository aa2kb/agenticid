import { createMiddleware } from "hono/factory";

import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { dataPath } from "../keys/data-path";
import { forReading } from "../keys/for-reading";
import { ApiProblemError } from "./problem";
import type { ApiEnv } from "./route";

/** Who a request acts as: the key's agent, or on a read of its data the agent an Admin selected with `?agent=`. */
async function actorFor(key: Actor, method: string, selected: string[]): Promise<Actor> {
  if (selected.length === 0) return key;
  if (method !== "GET" || selected.length !== 1) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      "An agent selector is only allowed once on a read",
    );
  }
  return forReading(key, selected[0]);
}

/** The key authentication of the public API: sets `actor`, or refuses the request with 401. */
export const keyIdentity = createMiddleware<ApiEnv>(async (c, next) => {
  const key = await actorForKey(c.req.header("authorization"));
  if (!key) throw new ApiProblemError(401, "unauthorized", "A valid API key is required");
  const selected = dataPath(c.req.path) ? c.req.queries("agent") : undefined;
  c.set("actor", await actorFor(key, c.req.method, selected ?? []));
  await next();
});
