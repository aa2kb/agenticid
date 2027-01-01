/**
 * Server side of signing out. clerk-js clears the cookies it can see, but the server went on treating the visitor as
 * signed in for up to a minute after. GET /sign-out expires every cookie of the request (except the sidebar's) and
 * then goes to the sign-in page.
 */
import { APP_URL, SITE_URL } from "@/lib/brand";

/**
 * Cookies that sign-out leaves alone: the sidebar's own state. Every other cookie of the request goes, because a
 * Clerk session can sit in cookies that scripts cannot see or list (HttpOnly) under names and domains we do not control.
 */
const KEEP: ReadonlySet<string> = new Set(["sidebar_state"]);

const APP_HOST = new URL(APP_URL).hostname;
const SITE_HOST = new URL(SITE_URL).hostname;

/** Names of the cookies to expire in a Cookie header. */
export function sessionCookieNames(cookieHeader: string | null | undefined): string[] {
  const names = (cookieHeader ?? "").split(";").map((part) => part.split("=")[0]?.trim() ?? "");
  return [...new Set(names.filter((name) => name && !KEEP.has(name)))];
}

/**
 * Set-Cookie values that expire each named cookie. A cookie is identified by name, domain and path, so each is expired
 * as a host-only cookie, for this host's own domain and (in production) for the shared parent domain.
 */
export function expiredCookies(names: string[], hostname: string): string[] {
  const domains = [
    undefined,
    hostname,
    ...(hostname === APP_HOST || hostname === SITE_HOST ? [SITE_HOST] : []),
  ];
  const unique = [...new Set(domains)];
  return names.flatMap((name) =>
    unique.map(
      (domain) =>
        `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; SameSite=Lax${domain ? `; Domain=${domain}` : ""}`,
    ),
  );
}
