import { z } from "zod";

import { eventSchema } from "@/server/planning/api/event-schemas";

const eventEnvelope = z.object({ event: eventSchema });

/** Check guest state against the API contract even for CLI results. */
export function readEvent(payload: unknown): z.infer<typeof eventSchema> {
  return eventEnvelope.parse(payload).event;
}
