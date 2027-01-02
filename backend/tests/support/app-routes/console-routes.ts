import * as agentsRoute from "../../../routes/api/agents";
import * as consoleAgentProfile from "../../../routes/api/agents/[...path]";
import * as consoleKeys from "../../../routes/api/agents/[slug]/keys";
import * as consoleKey from "../../../routes/api/agents/[slug]/keys/[id]";
import * as consoleCalendar from "../../../routes/api/calendar/[...path]";
import * as consoleDatabases from "../../../routes/api/databases/[...path]";
import * as consoleDrives from "../../../routes/api/drives/[...path]";
import * as consoleInvitations from "../../../routes/api/invitations/[...path]";
import * as me from "../../../routes/api/me";
import * as messageList from "../../../routes/api/messages";
import * as attachmentFile from "../../../routes/api/messages/[id]/attachments/[attachmentId]";
import * as rawFile from "../../../routes/api/messages/[id]/raw";
import * as consoleRepos from "../../../routes/api/repos/[...path]";
import * as consoleTasks from "../../../routes/api/tasks/[...path]";
import * as consoleTeams from "../../../routes/api/teams/[...path]";
import * as settings from "../../../routes/api/workspace/[...path]";
import * as workspaces from "../../../routes/api/workspaces";
import { ANY_METHOD } from "./route";
import type { TestRoute } from "./route";

/** What the console's screens call. */
export const consoleRoutes: readonly TestRoute[] = [
  [ANY_METHOD, "/api/drives/*", consoleDrives.GET],
  [ANY_METHOD, "/api/drives", consoleDrives.GET],
  [ANY_METHOD, "/api/databases/*", consoleDatabases.GET],
  [ANY_METHOD, "/api/databases", consoleDatabases.GET],
  [ANY_METHOD, "/api/repos/*", consoleRepos.GET],
  [ANY_METHOD, "/api/repos", consoleRepos.GET],
  [ANY_METHOD, "/api/calendar/*", consoleCalendar.GET],
  [ANY_METHOD, "/api/tasks/*", consoleTasks.GET],
  [ANY_METHOD, "/api/teams/*", consoleTeams.GET],
  [ANY_METHOD, "/api/teams", consoleTeams.GET],
  [ANY_METHOD, "/api/invitations/*", consoleInvitations.GET],
  [ANY_METHOD, "/api/invitations", consoleInvitations.GET],
  [
    ["GET", "POST", "PUT"],
    "/api/agents/:slug/:kind{profile|activity|avatar}/*",
    consoleAgentProfile.GET,
  ],
  [
    ["GET", "POST", "PUT"],
    "/api/agents/:slug/:kind{profile|activity|avatar}",
    consoleAgentProfile.GET,
  ],
  [["GET"], "/api/me", me.GET],
  [["GET"], "/api/workspace/*", settings.GET],
  [["PATCH"], "/api/workspace/*", settings.PATCH],
  [["GET"], "/api/workspaces", workspaces.GET],
  [["POST"], "/api/workspaces", workspaces.POST],
  [["POST"], "/api/agents", agentsRoute.POST],
  [["GET"], "/api/agents/:slug/keys", consoleKeys.GET],
  [["POST"], "/api/agents/:slug/keys", consoleKeys.POST],
  [["PATCH"], "/api/agents/:slug/keys", consoleKeys.PATCH],
  [["DELETE"], "/api/agents/:slug/keys/:id", consoleKey.DELETE],
  [["GET"], "/api/messages", messageList.GET],
  [["GET"], "/api/messages/:id/raw", rawFile.GET],
  [["GET"], "/api/messages/:id/attachments/:attachmentId", attachmentFile.GET],
];
