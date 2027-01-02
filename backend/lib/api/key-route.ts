import { keyIdentity } from "./key-identity";
import { managerIdentity } from "./manager-identity";
import { routeWith } from "./route";
import type { ApiRoute, DeclaredRoute } from "./route";

const IDENTITIES = { "any key": keyIdentity, manager: managerIdentity };

/** A route behind an agent key. `manager` routes are refused before the request body is read. */
export const keyRoute = <const R extends DeclaredRoute>(
  who: keyof typeof IDENTITIES,
  route: R,
): ApiRoute<R> => routeWith({ identify: IDENTITIES[who], by: "agent key" }, route);
