import type { planningEvents } from "@schema";

import type { ActivityEvent } from "../../agents/activity/activity-event";

export type PlanningRow = typeof planningEvents.$inferSelect;

/** What one planning action says on a profile. `source` is the API path of its record, without the agent it is about. */
export type ActivityEntry = Pick<ActivityEvent, "type" | "title" | "detail"> & { source: string };
