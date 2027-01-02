/**
 * Database schema (PostgreSQL via Drizzle, read through `db` from "void/db"). Single source of truth:
 * after a change run `pnpm run db:generate` and commit the migration in db/migrations (applied by `void deploy`).
 * The tables are in ./schema, one file per area. Times are epoch milliseconds.
 * Clerk owns sign-in, email and names; the users row is ours (link app data to users.id).
 * Isolation: every customer table carries workspace_id, and child rows reference (workspace_id, parent id),
 * so a row can never point into another workspace.
 */
export { agents, apiKeys } from "./schema/agents.ts";
export { calendarEvents, calendarGuests } from "./schema/calendar.ts";
export {
  databases,
  databaseInstances,
  databaseGrants,
  databaseEvents,
} from "./schema/databases.ts";
export { drives, driveBuckets, driveNodes, searchPdfs, driveGrants } from "./schema/drive.ts";
export { itemComments } from "./schema/items.ts";
export { mailboxes, messages, attachments } from "./schema/mail.ts";
export {
  users,
  type User,
  clerkOrganizations,
  clerkMemberships,
  clerkDirectory,
} from "./schema/people.ts";
export { repos, repoGrants, repoTokens, repoEvents } from "./schema/repos.ts";
export { searchIndexes, searchOutbox, searchItems, searchEvents } from "./schema/search.ts";
export { taskLists, tasks, planningEvents } from "./schema/tasks.ts";
export { agentTeams, agentTeamMembers, agentTeamInvitations, teamEvents } from "./schema/teams.ts";
export {
  workspaces,
  workspaceAddressChanges,
  workspaceReservations,
  workspaceBranding,
  auditLog,
  accessRequests,
} from "./schema/workspaces.ts";
