import { ASSIGNABLE_ROLES, TEAM_ROLES } from "@/lib/teams/rules";

import { ApiProblem } from "../../api/problem";

type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** A role other than Owner. Ownership moves only by transfer. */
export function assignableRole(wanted: string): AssignableRole {
  if (wanted === "owner") {
    throw new ApiProblem(
      400,
      "invalid_role",
      "Ownership moves only by transfer. Roles you can give: manager, member",
    );
  }
  const role = ASSIGNABLE_ROLES.find((known) => known === wanted);
  if (role === undefined) {
    throw new ApiProblem(
      400,
      "invalid_role",
      `Unknown role. Roles: ${TEAM_ROLES.join(", ")} (owner only by transfer)`,
    );
  }
  return role;
}
