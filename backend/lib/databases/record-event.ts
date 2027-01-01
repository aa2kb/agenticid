import { logFailure } from "../log-failure";
import { searchLayoutChanged } from "../search/layout";
import type { Who } from "./access";
import { eventInsert } from "./event-insert";
import type { EventInput } from "./event-insert";

/** Records the event of a change that already committed in the database's own D1. A failure is logged, never fatal. */
export async function recordEvent(who: Who, event: EventInput): Promise<void> {
  try {
    await eventInsert(who, event);
    await searchLayoutChanged(who.workspaceId, event);
  } catch (error) {
    logFailure(`Could not record database event ${event.action}`, "error")(error);
  }
}
