/**
 * The app as Void wires it (global middleware, then the route or page loader), on a plain Hono app for tests.
 * Add a line here for each route or page loader a test calls.
 */
import { Hono } from "hono";
import hostsMiddleware from "../../middleware/00.hosts";
import clerkMiddleware from "../../middleware/01.clerk";
import * as keysPage from "../../pages/app/keys.server";
import * as agentPage from "../../pages/app/agents/[slug].server";
import * as agentsPage from "../../pages/app/agents.server";
import * as calendarPage from "../../pages/app/calendar.server";
import * as databasesPage from "../../pages/app/databases.server";
import * as drivePage from "../../pages/app/drive.server";
import * as tasksPage from "../../pages/app/tasks.server";
import * as inboxPage from "../../pages/app/inbox.server";
import * as appPage from "../../pages/app/index.server";
import * as orgChartPage from "../../pages/app/org-chart.server";
import * as settingsPage from "../../pages/app/settings.server";
import * as webhooksPage from "../../pages/app/webhooks.server";
import * as demoInboxPage from "../../pages/demo/inbox.server";
import * as rsvpPage from "../../pages/rsvp/[token].server";
import * as signInPage from "../../pages/sign-in.server";
import * as installSh from "../../routes/install.sh";
import * as llms from "../../routes/llms.txt";
import * as mcp from "../../routes/mcp";
import * as agentApi from "../../routes/v1/[...path]";
import * as consoleDrives from "../../routes/api/drives/[...path]";
import * as consoleDatabases from "../../routes/api/databases/[...path]";
import * as consoleRepos from "../../routes/api/repos/[...path]";
import * as git from "../../routes/git/[...path]";
import * as consoleCalendar from "../../routes/api/calendar/[...path]";
import * as consoleTasks from "../../routes/api/tasks/[...path]";
import * as consoleTeams from "../../routes/api/teams/[...path]";
import * as consoleInvitations from "../../routes/api/invitations/[...path]";
import * as consoleAgentProfile from "../../routes/api/agents/[...path]";
import * as agentsRoute from "../../routes/api/agents";
import * as consoleKeys from "../../routes/api/agents/[slug]/keys";
import * as consoleKey from "../../routes/api/agents/[slug]/keys/[id]";
import * as accessRequests from "../../routes/api/access-requests";
import * as rsvpRoute from "../../routes/api/rsvp/[token]";
import * as health from "../../routes/api/health";
import * as me from "../../routes/api/me";
import * as messageList from "../../routes/api/messages";
import * as attachmentFile from "../../routes/api/messages/[id]/attachments/[attachmentId]";
import * as rawFile from "../../routes/api/messages/[id]/raw";
import * as workspaces from "../../routes/api/workspaces";
import * as pricing from "../../routes/pricing";
import * as signOut from "../../routes/sign-out";
import * as signUp from "../../routes/sign-up";

export const TEST_ORIGIN = "https://app.example.com";

type Handler = (c: never) => unknown;

/** Void turns a handler's return value into a response; plain Hono needs it done here. */
const route = (handler: Handler) => async (c: { json: (value: unknown) => Response }) => {
  const result = await handler(c as never);
  return result instanceof Response ? result : c.json(result ?? null);
};

const app = new Hono()
  .use("*", hostsMiddleware as never)
  .use("*", clerkMiddleware as never)
  .get("/api/health", route(health.GET as Handler) as never)
  .get("/llms.txt", route(llms.GET as Handler) as never)
  .get("/install.sh", route(installSh.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/v1/*", route(agentApi.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/drives/*", route(consoleDrives.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/drives", route(consoleDrives.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/databases/*", route(consoleDatabases.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/databases", route(consoleDatabases.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/repos/*", route(consoleRepos.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/repos", route(consoleRepos.GET as Handler) as never)
  .on(["GET", "POST"], "/git/*", route(git.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/calendar/*", route(consoleCalendar.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/tasks/*", route(consoleTasks.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/teams/*", route(consoleTeams.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/teams", route(consoleTeams.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/invitations/*", route(consoleInvitations.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/api/invitations", route(consoleInvitations.GET as Handler) as never)
  .on(["GET", "POST", "PUT"], "/api/agents/:slug/:kind{profile|activity|avatar}/*", route(consoleAgentProfile.GET as Handler) as never)
  .on(["GET", "POST", "PUT"], "/api/agents/:slug/:kind{profile|activity|avatar}", route(consoleAgentProfile.GET as Handler) as never)
  .on(["GET", "POST", "DELETE"], "/mcp", route(mcp.POST as Handler) as never)
  .get("/api/me", route(me.GET as Handler) as never)
  .get("/api/workspaces", route(workspaces.GET as Handler) as never)
  .post("/api/workspaces", route(workspaces.POST as Handler) as never)
  .post("/api/access-requests", route(accessRequests.POST as Handler) as never)
  .get("/sign-out", route(signOut.GET as Handler) as never)
  .get("/sign-up", route(signUp.GET as Handler) as never)
  .get("/pricing", route(pricing.GET as Handler) as never)
  .post("/api/agents", route(agentsRoute.POST as Handler) as never)
  .get("/api/agents/:slug/keys", route(consoleKeys.GET as Handler) as never)
  .post("/api/agents/:slug/keys", route(consoleKeys.POST as Handler) as never)
  .patch("/api/agents/:slug/keys", route(consoleKeys.PATCH as Handler) as never)
  .delete("/api/agents/:slug/keys/:id", route(consoleKey.DELETE as Handler) as never)
  .get("/api/messages", route(messageList.GET as Handler) as never)
  .get("/api/messages/:id/raw", route(rawFile.GET as Handler) as never)
  .get("/api/messages/:id/attachments/:attachmentId", route(attachmentFile.GET as Handler) as never)
  .get("/app", route(appPage.loader as Handler) as never)
  .get("/app/drive", route(drivePage.loader as Handler) as never)
  .get("/app/databases", route(databasesPage.loader as Handler) as never)
  .get("/app/calendar", route(calendarPage.loader as Handler) as never)
  .get("/rsvp/:token", route(rsvpPage.loader as Handler) as never)
  .get("/api/rsvp/:token", route(rsvpRoute.GET as Handler) as never)
  .post("/api/rsvp/:token", route(rsvpRoute.POST as Handler) as never)
  .get("/app/tasks", route(tasksPage.loader as Handler) as never)
  .get("/app/inbox", route(inboxPage.loader as Handler) as never)
  .get("/app/keys", route(keysPage.loader as Handler) as never)
  .get("/app/agents", route(agentsPage.loader as Handler) as never)
  .get("/app/agents/:slug", route(agentPage.loader as Handler) as never)
  .get("/app/org-chart", route(orgChartPage.loader as Handler) as never)
  .get("/app/settings", route(settingsPage.loader as Handler) as never)
  .get("/app/webhooks", route(webhooksPage.loader as Handler) as never)
  .get("/demo/inbox", route(demoInboxPage.loader as Handler) as never)
  .get("/sign-in", route(signInPage.loader as Handler) as never);

type Options = { origin?: string; bearer?: string; cookie?: string; document?: boolean; method?: "POST" | "PATCH" | "PUT" | "DELETE"; body?: string | Uint8Array; headers?: Record<string, string> };

/** Sends a request. `origin`: another host than the app's; `bearer`: Authorization token; `cookie`: __session token; `document`: a browser page load. */
export function request(path: string, { origin = TEST_ORIGIN, bearer, cookie, document, method, body, headers: extra }: Options = {}) {
  const headers = new Headers(extra);
  if (bearer) headers.set("authorization", `Bearer ${bearer}`);
  if (cookie) headers.set("cookie", `__session=${cookie}; __client_uat=${Math.floor(Date.now() / 1000) - 10}`);
  if (document) {
    headers.set("accept", "text/html");
    headers.set("sec-fetch-dest", "document");
  }
  return app.request(`${origin}${path}`, { headers, method, body: body as BodyInit | undefined });
}
