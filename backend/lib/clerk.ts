/**
 * Clerk on the server. Every request is authenticated once by middleware/01.clerk.ts:
 * - pages: the `__session` cookie that clerk-js keeps fresh (same origin);
 * - API clients: `Authorization: Bearer <session token>`.
 * When a page request carries an expired or missing-but-expected session, Clerk asks for a "handshake":
 * a redirect to the Frontend API that refreshes the cookie and comes straight back.
 */
import { createClerkClient } from "@clerk/backend";

import { logFailure } from "./log-failure";
import { toSessionClaims } from "./session-claims";
import type { SessionClaims } from "./session-claims";

export type ClerkKeys = {
  secretKey: string;
  publishableKey: string;
  /** PEM public key of the instance: verifies tokens without fetching the JWKS (tests use their own). */
  jwtKey?: string | undefined;
  /** Origins allowed in the token's azp claim. Undefined = not checked (local development). */
  authorizedParties?: string[] | undefined;
};

export type ClerkResult =
  | { kind: "signed-in"; claims: SessionClaims; issued: number }
  | { kind: "signed-out" }
  /** Page request whose session must be refreshed first: return this redirect as is. */
  | { kind: "handshake"; headers: Headers };

/** Authenticates a request with Clerk (cookie or Bearer). Never throws: failures count as signed out. */
export async function authenticate(request: Request, keys: ClerkKeys): Promise<ClerkResult> {
  try {
    const clerk = createClerkClient({
      secretKey: keys.secretKey,
      publishableKey: keys.publishableKey,
      ...(keys.jwtKey ? { jwtKey: keys.jwtKey } : {}),
    });
    const state = await clerk.authenticateRequest(request, {
      ...(keys.authorizedParties ? { authorizedParties: keys.authorizedParties } : {}),
      acceptsToken: "session_token",
    });
    if (state.status === "handshake") return { kind: "handshake", headers: state.headers };
    if (!state.isAuthenticated) return { kind: "signed-out" };
    const payload = state.toAuth().sessionClaims;
    const claims = toSessionClaims(payload);
    return claims
      ? { kind: "signed-in", claims, issued: Number(payload.iat) * 1000 }
      : { kind: "signed-out" };
  } catch (error) {
    logFailure("A session could not be checked")(error);
    return { kind: "signed-out" };
  }
}
