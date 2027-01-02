import * as agentsPage from "../../../pages/agents.server";
import * as agentPage from "../../../pages/agents/[slug].server";
import * as calendarPage from "../../../pages/calendar.server";
import * as databasesPage from "../../../pages/databases.server";
import * as demoInboxPage from "../../../pages/demo/inbox.server";
import * as drivePage from "../../../pages/drive.server";
import * as inboxPage from "../../../pages/inbox.server";
import * as appPage from "../../../pages/index.server";
import * as keysPage from "../../../pages/keys.server";
import * as orgChartPage from "../../../pages/org-chart.server";
import * as rsvpPage from "../../../pages/rsvp/[token].server";
import * as settingsPage from "../../../pages/settings.server";
import * as signInPage from "../../../pages/sign-in.server";
import * as tasksPage from "../../../pages/tasks.server";
import * as webhooksPage from "../../../pages/webhooks.server";
import type { TestRoute } from "./route";

/** The page loaders. */
export const pageRoutes: readonly TestRoute[] = [
  [["GET"], "/", appPage.loader],
  [["GET"], "/drive", drivePage.loader],
  [["GET"], "/databases", databasesPage.loader],
  [["GET"], "/calendar", calendarPage.loader],
  [["GET"], "/rsvp/:token", rsvpPage.loader],
  [["GET"], "/tasks", tasksPage.loader],
  [["GET"], "/inbox", inboxPage.loader],
  [["GET"], "/keys", keysPage.loader],
  [["GET"], "/agents", agentsPage.loader],
  [["GET"], "/agents/:slug", agentPage.loader],
  [["GET"], "/org-chart", orgChartPage.loader],
  [["GET"], "/settings", settingsPage.loader],
  [["GET"], "/webhooks", webhooksPage.loader],
  [["GET"], "/demo/inbox", demoInboxPage.loader],
  [["GET"], "/sign-in", signInPage.loader],
];
