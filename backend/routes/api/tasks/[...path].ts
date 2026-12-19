import { handleConsolePlanning } from "@/server/planning/console-handler";

/** The console's Tasks API (/api/tasks…): the same routes and rules as /v1 (backend/lib/planning/routes.ts). */
export const GET = handleConsolePlanning;
export const POST = handleConsolePlanning;
export const PATCH = handleConsolePlanning;
export const PUT = handleConsolePlanning;
export const DELETE = handleConsolePlanning;
