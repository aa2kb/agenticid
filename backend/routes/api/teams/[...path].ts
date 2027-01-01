/** The console's Teams API (/api/teams…, /api/invitations…): the same routes and rules as /v1 (backend/lib/teams/routes.ts). */
export {
  handleConsoleTeams as GET,
  handleConsoleTeams as POST,
  handleConsoleTeams as PATCH,
  handleConsoleTeams as PUT,
  handleConsoleTeams as DELETE,
} from "@/server/teams/console-handler";
