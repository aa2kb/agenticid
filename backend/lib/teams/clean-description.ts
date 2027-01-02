import { TEAM_DESCRIPTION_MAX } from "@/lib/teams/rules";

import { ApiProblemError } from "../api/problem";

/** A team's description as it is stored; 400 for control characters and overlong text. */
export function cleanDescription(raw: string): string {
  const text = raw.trim();
  if (/\p{Cc}/u.test(text.replaceAll(/[\n\t]/g, ""))) {
    throw new ApiProblemError(400, "invalid_request", "description: No control characters");
  }
  if (text.length > TEAM_DESCRIPTION_MAX) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      `description: At most ${TEAM_DESCRIPTION_MAX} characters`,
    );
  }
  return text;
}
