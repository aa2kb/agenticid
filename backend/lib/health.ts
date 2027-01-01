import { sql } from "void/db";

import { db } from "@/server/database";

import { logFailure } from "./log-failure";

export type HealthResponse = { status: "ok" | "degraded"; database: boolean };

/** Builds the health payload from the database check. */
export function toHealthResponse(database: boolean): HealthResponse {
  return { status: database ? "ok" : "degraded", database };
}

/** True when the database answers a trivial query. */
export async function pingDb(): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch (error) {
    logFailure("The database did not answer", "error")(error);
    return false;
  }
}
