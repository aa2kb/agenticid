import { isClerkAPIResponseError } from "@clerk/backend/errors";

import { ApiProblemError } from "../api/problem";
import { accountEnabled } from "../clerk/account-enabled";
import { organizationIdsOf } from "../clerk/organization-ids-of";
import { directoryReady } from "../directory/directory-ready";
import { membership } from "../directory/membership";
import { clerkUnavailable } from "./clerk-unavailable";
import type { OwnerStanding } from "./model";

/** Whether Clerk says no: with a value that `accepts` turns down, or because it does not know the user. */
function isDenied<T>(answer: PromiseSettledResult<T>, accepts: (value: T) => boolean): boolean {
  if (answer.status === "fulfilled") return !accepts(answer.value);
  return isClerkAPIResponseError(answer.reason) && answer.reason.status === 404;
}

/** Whether this person still has an account and is a member of the organization, from our directory or else from Clerk. */
export async function clerkStanding(clerkUserId: string, orgId: string): Promise<OwnerStanding> {
  if (await directoryReady()) {
    return (await membership(clerkUserId, orgId)) ? "active" : "inactive";
  }
  const [account, organizations] = await Promise.allSettled([
    accountEnabled(clerkUserId),
    organizationIdsOf(clerkUserId),
  ]);
  if (isDenied(account, (enabled) => enabled)) return "account";
  if (isDenied(organizations, (ids) => ids.includes(orgId))) return "inactive";
  for (const answer of [account, organizations]) {
    if (answer.status === "rejected" && !clerkUnavailable(answer.reason)) {
      throw new ApiProblemError(
        503,
        "members_unavailable",
        "Membership cannot be checked right now. Try again in a moment",
      );
    }
  }
  // Only an existing token issued in a verified organization session can get here. On a transient outage,
  // retain that decision, still enforcing revocation, expiry, workspace and current repository grants.
  // Retry both checks on the very next Git request. Never store a positive result from an outage.
  return "active";
}
