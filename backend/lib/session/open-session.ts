import type { User } from "@schema";

import type { ClerkResult } from "../clerk";
import { directoryReady } from "../directory/directory-ready";
import { membership } from "../directory/membership";
import type { SessionClaims } from "../session-claims";
import { userForSession } from "../users";
import type { Refusal, Session } from "./session";

type SignedIn = Extract<ClerkResult, { kind: "signed-in" }>;

const refuse = (status: 401 | 403, code: string, message: string): Refusal => ({
  refused: { status, code, message },
});

/** A session issued before the user's sessions were ended no longer counts. */
const isCurrent = ({ invalidBefore }: User, issued: number): boolean =>
  !invalidBefore || issued > invalidBefore.getTime();

/** The role in the session's workspace: from the synchronized directory once it is ready, from the session token until then. */
async function roleIn(claims: SessionClaims, orgId: string): Promise<string | Refusal | null> {
  if (!(await directoryReady())) return claims.orgRole;
  const role = await membership(claims.clerkUserId, orgId);
  if (!role) return refuse(403, "forbidden", "Workspace membership required");
  return role;
}

/** Opens a signed-in session, or refuses it. `expectedOrg` is the workspace the console believes it shows. */
export async function openSession(
  { claims, issued }: SignedIn,
  expectedOrg: string | undefined,
): Promise<Session | Refusal> {
  const { orgId, orgRole } = claims;
  if (expectedOrg && expectedOrg !== orgId) return refuse(403, "forbidden", "Workspace changed");
  const user = await userForSession(claims);
  if (!user || !isCurrent(user, issued)) return refuse(401, "unauthorized", "Sign in required");
  const role = orgId ? await roleIn(claims, orgId) : orgRole;
  return role !== null && typeof role === "object" ? role : { user, orgId, role };
}
