/**
 * Clerk on every request (pages and API): sets c.var.user (users row or null) and the shared page data.
 * It never blocks; access is decided per handler with requireUser / requirePageUser (backend/lib/guards.ts).
 * Page requests with a stale session get Clerk's handshake redirect, which refreshes the cookie and returns.
 */
import type { Context } from "hono";
import { defineMiddleware } from "void";
import type { CloudEnv } from "void";

import { clerkKeys } from "@/server/auth-config";
import { authenticate } from "@/server/clerk";
import { apiError } from "@/server/errors";
import { toPublicUser } from "@/server/public-user";
import "@/server/context";
import { screenUrl } from "@/server/screen-url";
import { openSession } from "@/server/session/open-session";
import type { Session } from "@/server/session/session";
import { skipsSession } from "@/server/session/skips-session";

const NOBODY: Session = { user: null, orgId: null, role: null };

function setSession(c: Context<CloudEnv>, { user, orgId, role }: Session): void {
  c.set("currentUser", user);
  c.set("orgId", orgId);
  c.set("orgRole", role);
  c.set("sessionEmail", user?.email ?? null);
}

/** The request Clerk checks: a screen's JSON endpoint counts as the screen, so a handshake returns the browser there. */
function checkedRequest({ raw, method, url }: Context<CloudEnv>["req"]): Request {
  const screen = screenUrl(new URL(url));
  return method !== "GET" || screen.href === url
    ? raw
    : new Request(screen, { headers: raw.headers });
}

export default defineMiddleware(async (c, next) => {
  if (skipsSession(new URL(c.req.url), c.req.path)) {
    setSession(c, NOBODY);
    c.set("shared", { user: null });
    return next();
  }
  const result = await authenticate(checkedRequest(c.req), clerkKeys());
  if (result.kind === "handshake") {
    return new Response(null, { status: 307, headers: result.headers });
  }
  const session =
    result.kind === "signed-in" ? await openSession(result, c.req.header("x-console-org")) : NOBODY;
  if ("refused" in session) {
    const { status, code, message } = session.refused;
    return c.json(apiError(code, message), status);
  }
  setSession(c, session);
  // The sidebar's own cookie, so a full page load draws it as it was left (shared/hooks/use-sidebar-open.ts).
  c.set("shared", {
    user: session.user && toPublicUser(session.user),
    sidebarOpen: !c.req.header("cookie")?.includes("sidebar_state=false"),
  });
  return next();
});
