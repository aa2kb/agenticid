import { isRecord } from "@/lib/is-record";

/**
 * What the Clerk session token tells us about the user. Email and names are custom claims
 * (clerk/config.json → session.claims), so no Clerk API call is needed per request.
 */
export type SessionClaims = {
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string;
  /** The active Clerk Organization, or null for a personal session. */
  orgId: string | null;
  /** The user's role in it ("org:admin", "org:member"), or null. */
  orgRole: string | null;
};

export const ADMIN_ROLE = "org:admin";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Session token v2 puts the active organization in `o.id` and the role, without "org:", in `o.rol`; v1 in `org_id` and `org_role`. */
function activeOrg(payload: Record<string, unknown>): Pick<SessionClaims, "orgId" | "orgRole"> {
  const org = isRecord(payload.o) ? payload.o : {};
  const id = text(org.id) || text(payload.org_id);
  if (!id.startsWith("org_")) return { orgId: null, orgRole: null };
  const role = text(org.rol) ? `org:${text(org.rol)}` : text(payload.org_role);
  return { orgId: id, orgRole: role || null };
}

/** Validated claims, or null when the token lacks what the API needs or the session is not active. */
export function toSessionClaims(payload: unknown): SessionClaims | null {
  if (!isRecord(payload)) return null;
  const sub = text(payload.sub);
  const email = text(payload.email).toLowerCase();
  // "pending" while the user still has a Clerk task to finish; only active sessions may call the API.
  if (payload.sts !== undefined && payload.sts !== "active") return null;
  if (!sub.startsWith("user_") || !EMAIL.test(email)) return null;
  return {
    clerkUserId: sub,
    email,
    firstName: text(payload.first_name),
    lastName: text(payload.last_name),
    ...activeOrg(payload),
  };
}
