import * as homeData from "../../../routes/api/console";
import * as agentsData from "../../../routes/api/console/agents";
import * as calendarScreen from "../../../routes/api/console/calendar";
import * as databasesScreen from "../../../routes/api/console/databases";
import * as driveScreen from "../../../routes/api/console/drive";
import * as inboxScreen from "../../../routes/api/console/inbox";
import * as keysScreen from "../../../routes/api/console/keys";
import * as repositoriesScreen from "../../../routes/api/console/repositories";
import * as searchScreen from "../../../routes/api/console/search";
import * as settingsScreen from "../../../routes/api/console/settings";
import * as signInData from "../../../routes/api/console/sign-in";
import * as tasksScreen from "../../../routes/api/console/tasks";
import type { TestRoute } from "./route";

/** The data of each console screen. */
export const screenRoutes: readonly TestRoute[] = [
  [["GET"], "/api/console", homeData.GET],
  [["GET"], "/api/console/search", searchScreen.GET],
  [["GET"], "/api/console/inbox", inboxScreen.GET],
  [["GET"], "/api/console/drive", driveScreen.GET],
  [["GET"], "/api/console/databases", databasesScreen.GET],
  [["GET"], "/api/console/repositories", repositoriesScreen.GET],
  [["GET"], "/api/console/calendar", calendarScreen.GET],
  [["GET"], "/api/console/tasks", tasksScreen.GET],
  [["GET"], "/api/console/keys", keysScreen.GET],
  [["GET"], "/api/console/settings", settingsScreen.GET],
  [["GET"], "/api/console/agents", agentsData.GET],
  [["GET"], "/api/console/sign-in", signInData.GET],
];
