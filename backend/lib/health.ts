export type HealthResponse = { status: "ok" | "degraded"; database: boolean };

/** Builds the health payload from the database check. */
export function toHealthResponse(database: boolean): HealthResponse {
  return { status: database ? "ok" : "degraded", database };
}
