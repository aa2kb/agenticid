import { eventTitles } from "../calendar/event-titles";
import type { ActivityEntry, PlanningRow } from "./activity-entry";

const TITLES: Readonly<Record<string, string>> = {
  created: "Created event",
  updated: "Updated event",
  rescheduled: "Rescheduled event",
  responded: "Responded to invitation",
};

/** The calendar actions whose event still exists, by the id of the action. */
export async function calendarEntries(
  workspaceId: string,
  rows: PlanningRow[],
): Promise<ReadonlyMap<string, ActivityEntry>> {
  const actions = rows.filter((row) => row.kind === "calendar");
  const titles = await eventTitles(
    workspaceId,
    actions.map((row) => row.recordId),
  );
  const entries = new Map<string, ActivityEntry>();
  for (const { id, action, recordId } of actions) {
    const title = titles.get(recordId);
    if (title === undefined) continue;
    entries.set(id, {
      type: "calendar",
      title: `${TITLES[action] ?? action}: ${title}`,
      source: `/v1/calendar/events/${recordId}`,
      detail: { event: { id: recordId, title } },
    });
  }
  return entries;
}
