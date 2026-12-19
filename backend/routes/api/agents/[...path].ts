import { handleConsoleTeams } from "@/server/teams/console-handler";

/** The console's agent profile routes (/api/agents/<id or slug>/profile, /activity, /avatar): the same routes and rules as /v1. */
export const GET = handleConsoleTeams;
export const POST = handleConsoleTeams;
export const PUT = handleConsoleTeams;
