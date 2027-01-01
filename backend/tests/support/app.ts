/**
 * The app as Void wires it (global middleware, then the route or page loader), on a plain Hono app for tests.
 * Add a line here for each route or page loader a test calls.
 */
import { Hono } from "hono";

import hostsMiddleware from "../../middleware/00.hosts";
import clerkMiddleware from "../../middleware/01.clerk";
import * as agentsPage from "../../pages/agents.server";
import * as agentPage from "../../pages/agents/[slug].server";
import * as calendarPage from "../../pages/calendar.server";
import * as databasesPage from "../../pages/databases.server";
import * as demoInboxPage from "../../pages/demo/inbox.server";
import * as drivePage from "../../pages/drive.server";
import * as inboxPage from "../../pages/inbox.server";
import * as appPage from "../../pages/index.server";
import * as keysPage from "../../pages/keys.server";
import * as orgChartPage from "../../pages/org-chart.server";
import * as rsvpPage from "../../pages/rsvp/[token].server";
import * as settingsPage from "../../pages/settings.server";
import * as signInPage from "../../pages/sign-in.server";
import * as tasksPage from "../../pages/tasks.server";
import * as webhooksPage from "../../pages/webhooks.server";
import * as accessRequests from "../../routes/api/access-requests";
import * as agentsRoute from "../../routes/api/agents";
import * as consoleAgentProfile from "../../routes/api/agents/[...path]";
import * as consoleKeys from "../../routes/api/agents/[slug]/keys";
import * as consoleKey from "../../routes/api/agents/[slug]/keys/[id]";
import * as consoleCalendar from "../../routes/api/calendar/[...path]";
import * as homeData from "../../routes/api/console";
import * as agentsData from "../../routes/api/console/agents";
import * as calendarScreen from "../../routes/api/console/calendar";
import * as databasesScreen from "../../routes/api/console/databases";
import * as driveScreen from "../../routes/api/console/drive";
import * as inboxScreen from "../../routes/api/console/inbox";
import * as keysScreen from "../../routes/api/console/keys";
import * as repositoriesScreen from "../../routes/api/console/repositories";
import * as searchScreen from "../../routes/api/console/search";
import * as settingsScreen from "../../routes/api/console/settings";
import * as signInData from "../../routes/api/console/sign-in";
import * as tasksScreen from "../../routes/api/console/tasks";
import * as consoleDatabases from "../../routes/api/databases/[...path]";
import * as consoleDrives from "../../routes/api/drives/[...path]";
import * as health from "../../routes/api/health";
import * as consoleInvitations from "../../routes/api/invitations/[...path]";
import * as me from "../../routes/api/me";
import * as messageList from "../../routes/api/messages";
import * as attachmentFile from "../../routes/api/messages/[id]/attachments/[attachmentId]";
import * as rawFile from "../../routes/api/messages/[id]/raw";
import * as consoleRepos from "../../routes/api/repos/[...path]";
import * as rsvpRoute from "../../routes/api/rsvp/[token]";
import * as consoleTasks from "../../routes/api/tasks/[...path]";
import * as consoleTeams from "../../routes/api/teams/[...path]";
import * as settings from "../../routes/api/workspace/[...path]";
import * as workspaces from "../../routes/api/workspaces";
import * as git from "../../routes/git/[...path]";
import * as installSh from "../../routes/install.sh";
import * as llms from "../../routes/llms.txt";
import * as mcp from "../../routes/mcp";
import * as pricing from "../../routes/pricing";
import * as signOut from "../../routes/sign-out";
import * as signUp from "../../routes/sign-up";
import * as agentApi from "../../routes/v1/[...path]";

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
  .get("/api/console", route(homeData.GET) as never)
  .get("/api/console/search", route(searchScreen.GET) as never)
  .get("/api/console/inbox", route(inboxScreen.GET) as never)
  .get("/api/console/drive", route(driveScreen.GET) as never)
  .get("/api/console/databases", route(databasesScreen.GET) as never)
  .get("/api/console/repositories", route(repositoriesScreen.GET) as never)
  .get("/api/console/calendar", route(calendarScreen.GET) as never)
  .get("/api/console/tasks", route(tasksScreen.GET) as never)
  .get("/api/console/keys", route(keysScreen.GET) as never)
  .get("/api/console/settings", route(settingsScreen.GET) as never)
  .get("/api/console/agents", route(agentsData.GET) as never)
  .get("/api/console/sign-in", route(signInData.GET) as never)
  .get("/api/health", route(health.GET as Handler) as never)
  .get("/llms.txt", route(llms.GET as Handler) as never)
  .get("/install.sh", route(installSh.GET as Handler) as never)
  .on(["GET", "POST", "PATCH", "PUT", "DELETE"], "/v1/*", route(agentApi.GET as Handler) as never)
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/drives/*",
    route(consoleDrives.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/drives",
    route(consoleDrives.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/databases/*",
    route(consoleDatabases.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/databases",
    route(consoleDatabases.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/repos/*",
    route(consoleRepos.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/repos",
    route(consoleRepos.GET as Handler) as never,
  )
  .on(["GET", "POST"], "/git/*", route(git.GET as Handler) as never)
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/calendar/*",
    route(consoleCalendar.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/tasks/*",
    route(consoleTasks.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/teams/*",
    route(consoleTeams.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/teams",
    route(consoleTeams.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/invitations/*",
    route(consoleInvitations.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PATCH", "PUT", "DELETE"],
    "/api/invitations",
    route(consoleInvitations.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PUT"],
    "/api/agents/:slug/:kind{profile|activity|avatar}/*",
    route(consoleAgentProfile.GET as Handler) as never,
  )
  .on(
    ["GET", "POST", "PUT"],
    "/api/agents/:slug/:kind{profile|activity|avatar}",
    route(consoleAgentProfile.GET as Handler) as never,
  )
  .on(["GET", "POST", "DELETE"], "/mcp", route(mcp.POST as Handler) as never)
  .get("/api/me", route(me.GET as Handler) as never)
  .get("/api/workspace/*", route(settings.GET as Handler) as never)
  .patch("/api/workspace/*", route(settings.PATCH as Handler) as never)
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
  .get("/", route(appPage.loader as Handler) as never)
  .get("/drive", route(drivePage.loader as Handler) as never)
  .get("/databases", route(databasesPage.loader as Handler) as never)
  .get("/calendar", route(calendarPage.loader as Handler) as never)
  .get("/rsvp/:token", route(rsvpPage.loader as Handler) as never)
  .get("/api/rsvp/:token", route(rsvpRoute.GET as Handler) as never)
  .post("/api/rsvp/:token", route(rsvpRoute.POST as Handler) as never)
  .get("/tasks", route(tasksPage.loader as Handler) as never)
  .get("/inbox", route(inboxPage.loader as Handler) as never)
  .get("/keys", route(keysPage.loader as Handler) as never)
  .get("/agents", route(agentsPage.loader as Handler) as never)
  .get("/agents/:slug", route(agentPage.loader as Handler) as never)
  .get("/org-chart", route(orgChartPage.loader as Handler) as never)
  .get("/settings", route(settingsPage.loader as Handler) as never)
  .get("/webhooks", route(webhooksPage.loader as Handler) as never)
  .get("/demo/inbox", route(demoInboxPage.loader as Handler) as never)
  .get("/sign-in", route(signInPage.loader as Handler) as never);

type Options = {
  origin?: string | undefined;
  bearer?: string | undefined;
  cookie?: string | undefined;
  document?: boolean | undefined;
  method?: "POST" | "PATCH" | "PUT" | "DELETE" | undefined;
  body?: string | Uint8Array | undefined;
  headers?: Record<string, string> | undefined;
};

/** Sends a request. `origin`: another host than the app's; `bearer`: Authorization token; `cookie`: __session token; `document`: a browser page load. */
export function request(
  path: string,
  { origin = TEST_ORIGIN, bearer, cookie, document, method, body, headers: extra }: Options = {},
) {
  const headers = new Headers(extra);
  if (bearer) headers.set("authorization", `Bearer ${bearer}`);
  if (cookie) {
    headers.set(
      "cookie",
      `__session=${cookie}; __client_uat=${Math.floor(Date.now() / 1000) - 10}`,
    );
  }
  if (document) {
    headers.set("accept", "text/html");
    headers.set("sec-fetch-dest", "document");
  }
  return app.request(`${origin}${path}`, {
    headers,
    ...(method ? { method } : {}),
    ...(body === undefined ? {} : { body: body as BodyInit }),
  });
}
