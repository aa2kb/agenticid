/** The console's agent profile routes (/api/agents/<id or slug>/profile, /activity, /avatar): the same routes and rules as /v1. */
export {
  handleConsoleTeams as GET,
  handleConsoleTeams as POST,
  handleConsoleTeams as PUT,
} from "@/server/teams/console-handler";
