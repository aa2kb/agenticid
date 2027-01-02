import { ApiProblemError } from "../../api/problem";
import type { InvitationStatus } from "./invitation-info";

/** Why an invitation that is no longer pending cannot be answered or withdrawn. */
export function closedProblem(status: InvitationStatus): ApiProblemError {
  if (status === "expired") {
    return new ApiProblemError(
      409,
      "invitation_expired",
      "This invitation has expired. Ask for a new one",
    );
  }
  if (status === "revoked") {
    return new ApiProblemError(409, "invitation_revoked", "This invitation was revoked");
  }
  return new ApiProblemError(409, "invitation_closed", `This invitation is already ${status}`);
}
