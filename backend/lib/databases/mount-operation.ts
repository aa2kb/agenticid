import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import type { Operation } from "./operation";

type Mounted<R extends Operation> = ReturnType<typeof mountedRoute<R & { path: string }>>;

/** The route of an operation of the Databases API under this mount. */
export const mountOperation = <const R extends Operation>(mount: Mount, operation: R): Mounted<R> =>
  mountedRoute(mount, { ...operation, path: `/databases${operation.path}` });
