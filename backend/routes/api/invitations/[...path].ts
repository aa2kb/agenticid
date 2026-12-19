import { handleConsoleTeams } from "@/server/teams/console-handler";

/** The console's Teams API (/api/teams…, /api/invitations…): the same routes and rules as /v1 (backend/lib/teams/routes.ts). */
export const GET = handleConsoleTeams;
export const POST = handleConsoleTeams;
export const PATCH = handleConsoleTeams;
export const PUT = handleConsoleTeams;
export const DELETE = handleConsoleTeams;
