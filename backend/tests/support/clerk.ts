/**
 * Clerk test credentials: a throwaway RSA key pair per run (the server verifies with its public key as
 * CLERK_JWT_KEY, so no network), and Clerk-style session tokens signed with the private key.
 * Use with: vi.mock("void/env", async () => (await import("./clerk")).voidEnvMock());
 */
import { createSign, generateKeyPairSync } from "node:crypto";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

/** A production-style publishable key (pk_live_): development keys add Clerk's dev-browser handshake to page requests. */
export const TEST_PUBLISHABLE_KEY = `pk_live_${btoa("clerk.example.com$")}`;

/** The env the server sees in tests; a test may change WORKSPACE_CREATORS and MAIL_DELIVERY. */
export const testEnv = {
  CLERK_SECRET_KEY: "sk_test_unused",
  CLERK_JWT_KEY: keys.publicKey,
  VITE_CLERK_PUBLISHABLE_KEY: TEST_PUBLISHABLE_KEY,
  WORKSPACE_CREATORS: undefined as string | undefined,
  MAIL_DELIVERY: undefined as string | undefined,
};

/** Module replacement for void/env. */
export function voidEnvMock(): { env: typeof testEnv } {
  return { env: testEnv };
}

/** Header `cat` of Clerk session tokens: without it Clerk rejects the token type. */
const SESSION_TOKEN_CATEGORY = "cl_B7d4PD111AAA";

/** JSON in the base64 that token parts use. */
function json64(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const encoded = btoa(String.fromCodePoint(...bytes));
  return encoded.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** A Clerk-style RS256 session token with our custom claims (clerk/config.json → session.claims). */
export function sessionToken(claims: Record<string, unknown>, ttlSeconds = 60): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "https://clerk.example.com",
    sid: "sess_test",
    sts: "active",
    iat,
    nbf: iat - 5,
    exp: iat + ttlSeconds,
    ...claims,
  };
  const unsigned = `${json64({ alg: "RS256", typ: "JWT", kid: "ins_test", cat: SESSION_TOKEN_CATEGORY })}.${json64(payload)}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(keys.privateKey)
    .toString("base64url");
  return `${unsigned}.${signature}`;
}

/** Stable fake Clerk id per email, so signing in twice is the same Clerk user. */
export function clerkIdFor(email: string): string {
  return `user_test_${email.toLowerCase().replaceAll(/[^a-z0-9]/g, "_")}`;
}

/** A signed-in person: their Clerk account and session token. */
export type TestUser = { email: string; clerkUserId: string; token: string };

/** Signs in as a Clerk user: the token goes in `Authorization: Bearer` or the `__session` cookie. */
export function signIn(email: string, firstName = "Test", lastName = "User"): TestUser {
  const clerkUserId = clerkIdFor(email);
  return {
    email,
    clerkUserId,
    token: sessionToken({ sub: clerkUserId, email, first_name: firstName, last_name: lastName }),
  };
}
