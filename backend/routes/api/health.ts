import { defineHandler } from "void";

import { pingDb, toHealthResponse } from "@/server/health";

/** Public health check: GET /api/health (503 when the database is down). */
export const GET = defineHandler(async (c) => {
  const database = await pingDb();
  return c.json(toHealthResponse(database), database ? 200 : 503);
});
