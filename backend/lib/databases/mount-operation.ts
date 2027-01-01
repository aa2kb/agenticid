import type { MiddlewareHandler } from "hono";

import { routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import type { Operation } from "./operation";

/** Where the Databases API is mounted and who identifies its callers. */
export type Mount = {
  /** "/v1" for agent keys, "/api" for the console. */
  prefix: string;
  /** Sets the calling agent as `actor`. */
  identify: MiddlewareHandler<ApiEnv>;
  /** Whether the public API lists the routes under the agent-key security scheme. */
  documented: boolean;
};
type Mounted<R extends Operation> = ReturnType<typeof routeWith<R & { path: string }>>;

/** The route of an operation under this mount. */
export function mountOperation<const R extends Operation>(
  { documented, identify, prefix }: Mount,
  operation: R,
): Mounted<R> {
  const path = `${prefix}/databases${operation.path}`;
  return routeWith(identify, documented, { ...operation, path });
}
