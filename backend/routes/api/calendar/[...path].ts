/** The console's Calendar API (/api/calendar…): the same routes and rules as /v1 (backend/lib/planning/routes.ts). */
export {
  handleConsolePlanning as GET,
  handleConsolePlanning as POST,
  handleConsolePlanning as PATCH,
  handleConsolePlanning as PUT,
  handleConsolePlanning as DELETE,
} from "@/server/planning/console-handler";
