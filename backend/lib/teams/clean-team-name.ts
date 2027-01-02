import { TEAM_NAME_MAX } from "@/lib/teams/rules";

import { ApiProblemError } from "../api/problem";

/** A team's name as it is stored, on one line; 400 for an empty or overlong one. */
export function cleanTeamName(raw: string): string {
  const name = raw.trim().replaceAll(/\s+/g, " ");
  if (!name || /\p{Cc}/u.test(name)) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      "name: Give the team a name without line breaks",
    );
  }
  if (name.length > TEAM_NAME_MAX) {
    throw new ApiProblemError(400, "invalid_request", `name: At most ${TEAM_NAME_MAX} characters`);
  }
  return name;
}
