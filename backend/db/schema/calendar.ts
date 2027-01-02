/** Calendar events and their guests. */
import { boolean, foreignKey, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { epoch } from "./epoch.ts";

/**
 * An event on one agent's personal calendar. The owner is the organizer. Times are instants (epoch ms); `endsAt` is
 * exclusive. An all-day event covers whole days of the calendar's time zone (Asia/Dubai): midnight to midnight, the
 * last day included. A repeating event is stored once and expanded by whoever shows it.
 */
export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: text("id").primaryKey(), // ce_…
    workspaceId: text("workspace_id").notNull(),
    ownerAgentId: text("owner_agent_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    location: text("location").notNull().default(""),
    allDay: boolean("all_day").notNull().default(false),
    startsAt: epoch("starts_at").notNull(),
    endsAt: epoch("ends_at").notNull(),
    repeat: text("repeat", { enum: ["none", "daily", "weekly", "monthly"] })
      .notNull()
      .default("none"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("calendar_events_workspace_id").on(t.workspaceId, t.id),
    index("calendar_events_owner").on(t.workspaceId, t.ownerAgentId, t.startsAt),
    foreignKey({
      columns: [t.workspaceId, t.ownerAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/**
 * A guest of an event. `agentId` is set when the address is an agent of the workspace: that agent sees the event as an
 * invitation and answers it. Any other address is invited by email from the organizer's mailbox: its answer link is `rsvpToken`, and `delivery` is `emailed` once the mail was accepted, `failed` when it was refused or Email Service was unavailable.
 */
export const calendarGuests = pgTable(
  "calendar_guests",
  {
    id: text("id").primaryKey(), // cg_…
    workspaceId: text("workspace_id").notNull(),
    eventId: text("event_id").notNull(),
    email: text("email").notNull(), // lower-case
    agentId: text("agent_id"),
    response: text("response", { enum: ["needs_response", "accepted", "tentative", "declined"] })
      .notNull()
      .default("needs_response"),
    delivery: text("delivery", { enum: ["agent", "emailed", "not_sent", "failed"] })
      .notNull()
      .default("not_sent"),
    /** The secret of this guest's answer link (outside addresses only). It opens this one event and nothing else. */
    rsvpToken: text("rsvp_token"),
    invitedAt: epoch("invited_at").notNull(),
    respondedAt: epoch("responded_at"),
  },
  (t) => [
    uniqueIndex("calendar_guests_event_email").on(t.eventId, t.email),
    uniqueIndex("calendar_guests_rsvp_token").on(t.rsvpToken),
    index("calendar_guests_agent").on(t.workspaceId, t.agentId, t.response),
    foreignKey({
      columns: [t.workspaceId, t.eventId],
      foreignColumns: [calendarEvents.workspaceId, calendarEvents.id],
    }),
  ],
);
