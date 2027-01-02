import { defineHandler } from "void";

import { toHealthResponse } from "@/server/health";
import { pingDb } from "@/server/ping-db";

/** Public health check: GET /api/health (503 when the database is down). */
export const GET = defineHandler(async (c) => {
  const database = await pingDb();
  return c.json(toHealthResponse(database), database ? 200 : 503);
});
