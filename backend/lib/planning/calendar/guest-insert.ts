import { calendarGuests } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { newId } from "../../ids";
import { newRsvpToken } from "../mail/new-rsvp-token";
import type { InvitedGuest } from "./invited-guests";

type Invitation = { workspaceId: string; eventId: string; at: Date };

/** The row of a new guest: agents of the workspace see the event in their calendar; any other address is invited by email afterwards. */
export const guestInsert = (
  { email, agentId }: InvitedGuest,
  { workspaceId, eventId, at }: Invitation,
): SQLWrapper =>
  db.insert(calendarGuests).values({
    id: newId("cg"),
    workspaceId,
    eventId,
    email,
    agentId,
    delivery: agentId ? "agent" : "not_sent",
    rsvpToken: agentId ? null : newRsvpToken(),
    invitedAt: at,
  });
