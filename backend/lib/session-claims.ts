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
function activeOrg(p: Record<string, unknown>): Pick<SessionClaims, "orgId" | "orgRole"> {
  const o = p.o && typeof p.o === "object" ? (p.o as Record<string, unknown>) : {};
  const id = text(o.id) || text(p.org_id);
  if (!id.startsWith("org_")) return { orgId: null, orgRole: null };
  const role = text(o.rol) ? `org:${text(o.rol)}` : text(p.org_role);
  return { orgId: id, orgRole: role || null };
}

/** Validated claims, or null when the token lacks what the API needs or the session is not active. */
export function toSessionClaims(payload: unknown): SessionClaims | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  const sub = text(p.sub);
  const email = text(p.email).toLowerCase();
  // "pending" while the user still has a Clerk task to finish; only active sessions may call the API.
  if (p.sts !== undefined && p.sts !== "active") return null;
  if (!sub.startsWith("user_") || !EMAIL.test(email)) return null;
  return {
    clerkUserId: sub,
    email,
    firstName: text(p.first_name),
    lastName: text(p.last_name),
    ...activeOrg(p),
  };
}
