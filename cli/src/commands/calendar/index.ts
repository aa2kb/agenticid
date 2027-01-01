import type { Command } from "../../types";
import { calendarDeadlines } from "./deadlines";
import { calendarEventsCreate } from "./events/create";
import { calendarEventsDelete } from "./events/delete";
import { calendarEventsGet } from "./events/get";
import { calendarEventsList } from "./events/list";
import { calendarEventsRespond } from "./events/respond";
import { calendarEventsUpdate } from "./events/update";
import { calendarInvitations } from "./invitations";
import { calendarRsvpAnswer } from "./rsvp/answer";
import { calendarRsvpView } from "./rsvp/view";

/** The `calendar` commands, in the order the help lists them. */
export const CALENDAR_COMMANDS: readonly Command[] = [
  calendarEventsList,
  calendarEventsGet,
  calendarEventsCreate,
  calendarEventsUpdate,
  calendarEventsDelete,
  calendarEventsRespond,
  calendarRsvpView,
  calendarRsvpAnswer,
  calendarInvitations,
  calendarDeadlines,
];
