import type { TeamRole } from "@/lib/teams/rules";

import type { Standing } from "./standing";
import { teamError } from "./team-error";

/** Lets a workspace admin and the named roles pass; anyone else gets a 403 with this text. */
export function requireRole(standing: Standing, roles: readonly TeamRole[], refusal: string): void {
  const { admin, role } = standing;
  if (admin || (role !== null && roles.includes(role))) return;
  throw teamError.forbidden(refusal);
}
