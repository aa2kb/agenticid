import { defineMiddleware } from "void";

import { SIGN_OUT_PATH } from "@/lib/brand";
import { isRetiredAppPath, isSiteHost } from "@/lib/hosts";
import { clerkKeys } from "@/server/auth-config";
import { authenticate } from "@/server/clerk";
/**
 * Clerk on every request (pages and API): sets c.var.user (users row or null) and the shared page data.
 * It never blocks; access is decided per handler with requireUser / requirePageUser (backend/lib/guards.ts).
 * Page requests with a stale session get Clerk's handshake redirect, which refreshes the cookie and returns.
 */
import { directoryReady } from "@/server/directory/directory-ready";
import { membership } from "@/server/directory/membership";
import { screenUrl } from "@/server/screen-url";
import "@/server/context";
import { toPublicUser, userForSession } from "@/server/users";

export default defineMiddleware(async (c, next) => {
  // No Clerk session in three places. The agent API and MCP server know only agent keys (backend/lib/keys/actor.ts) and Git only its own tokens
  // (backend/lib/repos/git.ts), so no CSRF either.
  // The apex serves public docs and agent endpoints. Browser sessions and handshakes belong to the app origin.
  // /sign-out only expires cookies, so a stale session must not send it through a handshake first.
  // The retired /app paths are a plain 404 in every session state, so a stale session must not be sent round a handshake either.
  if (
    c.req.path === "/api/webhooks/clerk" ||
    c.req.path.startsWith("/v1/") ||
    c.req.path.startsWith("/git/") ||
    c.req.path === "/mcp" ||
    c.req.path === SIGN_OUT_PATH ||
    isRetiredAppPath(c.req.path) ||
    isSiteHost(new URL(c.req.url))
  ) {
    c.set("currentUser", null);
    c.set("orgId", null);
    c.set("orgRole", null);
    c.set("sessionEmail", null);
    c.set("shared", { user: null });
    return next();
  }
  const url = screenUrl(new URL(c.req.url));
  const request =
    c.req.method !== "GET" || url.href === c.req.url
      ? c.req.raw
      : new Request(url, { headers: c.req.raw.headers });
  const result = await authenticate(request, clerkKeys());
  if (result.kind === "handshake") {
    return new Response(null, { status: 307, headers: result.headers });
  }
  const expected = c.req.header("x-console-org");
  if (expected && result.kind === "signed-in" && expected !== result.claims.orgId) {
    return c.json({ error: { code: "forbidden", message: "Workspace changed" } }, 403);
  }
  const user = result.kind === "signed-in" ? await userForSession(result.claims) : null;
  let orgId: string | null = null;
  let role: string | null = null;
  if (result.kind === "signed-in") {
    if (!user || (user.invalidBefore && !(result.issued > +user.invalidBefore))) {
      return c.json({ error: { code: "unauthorized", message: "Sign in required" } }, 401);
    }
    orgId = result.claims.orgId;
    role = result.claims.orgRole;
    if (orgId && (await directoryReady())) {
      role = await membership(result.claims.clerkUserId, orgId);
      if (!role) {
        return c.json(
          { error: { code: "forbidden", message: "Workspace membership required" } },
          403,
        );
      }
    }
  }
  c.set("currentUser", user);
  c.set("orgId", orgId);
  c.set("orgRole", role);
  c.set("sessionEmail", user?.email ?? null);
  // The sidebar's own cookie, so a full page load draws it as it was left (shared/hooks/use-sidebar-open.ts).
  c.set("shared", {
    user: user && toPublicUser(user),
    sidebarOpen: !c.req.header("cookie")?.includes("sidebar_state=false"),
  });
  await next();
});
