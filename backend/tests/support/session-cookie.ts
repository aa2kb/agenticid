/** When everyone in the tests signed in, in seconds: always before their session token was made, as in a real browser. */
const SIGNED_IN_AT = 1;

/** The cookies of a signed-in browser. Clerk refuses a session that is older than the sign-in. */
export function sessionCookie(token: string): string {
  return `__session=${token}; __client_uat=${SIGNED_IN_AT}`;
}
