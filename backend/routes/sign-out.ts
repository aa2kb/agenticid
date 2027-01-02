import { defineHandler } from "void";

import { SIGN_IN_PATH } from "@/lib/brand";
import { redirectTo } from "@/server/answers/redirect-to";
import { sessionCookieNames } from "@/server/session-cookie-names";
import { expiredCookies } from "@/server/sign-out";

/**
 * Ends the server's view of the session: expires the Clerk session cookies, then shows the sign-in page.
 * The console's "Sign out" signs out of Clerk first (shared/hooks/use-sign-out.ts) and then loads this path;
 * it is also the way out of a stuck browser (docs/console.md). It changes nothing but the visitor's own cookies.
 */
export const GET = defineHandler((c) => {
  for (const cookie of expiredCookies(
    sessionCookieNames(c.req.header("cookie")),
    new URL(c.req.url).hostname,
  )) {
    c.header("Set-Cookie", cookie, { append: true });
  }
  c.header("Cache-Control", "no-store");
  return redirectTo(c, SIGN_IN_PATH);
});
