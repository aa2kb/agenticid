/**
 * Cookies that sign-out leaves alone: the sidebar's own state. Every other cookie of the request goes, because a
 * Clerk session can sit in cookies that scripts cannot see or list (HttpOnly) under names and domains we do not control.
 */
const KEEP: ReadonlySet<string> = new Set(["sidebar_state"]);

/** Names of the cookies to expire in a Cookie header. */
export function sessionCookieNames(cookieHeader: string | null | undefined): string[] {
  const names = (cookieHeader ?? "").split(";").map((part) => part.split("=")[0]?.trim() ?? "");
  return [...new Set(names.filter((name) => name !== "" && !KEEP.has(name)))];
}
