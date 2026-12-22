/**
 * Clerk on every request (pages and API): sets c.var.user (users row or null) and the shared page data.
 * It never blocks; access is decided per handler with requireUser / requirePageUser (backend/lib/guards.ts).
 * Page requests with a stale session get Clerk's handshake redirect, which refreshes the cookie and returns.
 */
import { defineMiddleware } from "void";
import { SIGN_OUT_PATH } from "@/lib/brand";
import { isRetiredAppPath, isSiteHost } from "@/lib/hosts";
import { clerkKeys } from "@/server/auth-config";
import { authenticate } from "@/server/clerk";
import "@/server/context";
import { toPublicUser, userForSession } from "@/server/users";

export default defineMiddleware(async (c, next) => {
  // No Clerk session in three places. The agent API and MCP server know only agent keys (backend/lib/keys/actor.ts) and Git only its own tokens
  // (backend/lib/repos/git.ts), so no CSRF either.
  // The apex serves only the landing page and the public static developer docs (/docs), and Clerk's handshake there is for an origin `authorizedParties` rejects.
  // /sign-out only expires cookies, so a stale session must not send it through a handshake first.
  // The retired /app paths are a plain 404 in every session state, so a stale session must not be sent round a handshake either.
  if (c.req.path.startsWith("/v1/") || c.req.path.startsWith("/git/") || c.req.path === "/mcp" || c.req.path === SIGN_OUT_PATH || isRetiredAppPath(c.req.path) || isSiteHost(new URL(c.req.url))) {
    c.set("currentUser", null);
    c.set("orgId", null);
    c.set("orgRole", null);
    c.set("sessionEmail", null);
    c.set("shared", { user: null });
    return next();
  }
  const result = await authenticate(c.req.raw, clerkKeys());
  if (result.kind === "handshake") return new Response(null, { status: 307, headers: result.headers });
  const user = result.kind === "signed-in" ? await userForSession(result.claims) : null;
  c.set("currentUser", user);
  c.set("orgId", result.kind === "signed-in" ? result.claims.orgId : null);
  c.set("orgRole", result.kind === "signed-in" ? result.claims.orgRole : null);
  c.set("sessionEmail", result.kind === "signed-in" ? result.claims.email : null);
  // The sidebar's own cookie, so a full page load draws it as it was left (shared/hooks/use-sidebar-open.ts).
  c.set("shared", { user: user && toPublicUser(user), sidebarOpen: !c.req.header("cookie")?.includes("sidebar_state=false") });
  await next();
});
