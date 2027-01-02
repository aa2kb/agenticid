import { ApiProblemError } from "../api/problem";
import { ROLES } from "./access";
import type { Role } from "./access";

/** Refuses a role that does not exist. */
export function checkRole(role: Role): void {
  if (ROLES.includes(role)) return;
  throw new ApiProblemError(422, "invalid_role", `role must be one of ${ROLES.join(", ")}`);
}
