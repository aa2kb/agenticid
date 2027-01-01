import { expect } from "vitest";

import type { PlanningSurface } from "../../../support/planning-surfaces";
import { at } from "./at-time";
import { invalidEvents } from "./invalid-events";
import { response } from "./planning-response";
import type { Step, Scenario } from "./planning-trace";
import { planningTrace } from "./planning-trace";

async function createEvents({
  surface,
  run,
  world,
}: Scenario): Promise<{ id: string; weeklyId: string; bobAddress: string }> {
  const bobAddress = `bob.${world.suffix}-co@mail.agenticid.cloud`;

  const made = await run(
    "create event with guests",
    surface.createEvent(world.ann, {
      title: "Standup",
      start: at(14, 9),
      end: at(14, 9, 30),
      location: "https://meet.example/x",
      notes: "Weekly",
      guests: [bobAddress, "outside@example.com"],
    }),
  );
  const id = response.event.parse(made.data).event.id;
  await run(
    "create all-day event",
    surface.createEvent(world.ann, {
      title: "Offsite",
      allDay: true,
      start: "2026-12-20",
      end: "2026-12-22",
    }),
  );
  const weekly = await run(
    "create repeating event",
    surface.createEvent(world.ann, {
      title: "Weekly sync",
      start: at(15, 11),
      end: at(15, 12),
      repeat: "weekly",
    }),
  );
  await run(
    "create in UTC",
    surface.createEvent(world.ann, {
      title: "Late",
      start: "2026-12-14T21:00:00Z",
      end: "2026-12-14T22:00:00Z",
    }),
  );

  return { id, weeklyId: response.event.parse(weekly.data).event.id, bobAddress };
}

async function reviseEvents(
  { surface, run, world }: Scenario,
  id: string,
  bobAddress: string,
): Promise<void> {
  await run("list in a range", surface.events(world.ann, { from: "2026-12-14", to: "2026-12-23" }));
  const page1 = await run(
    "list page 1",
    surface.events(world.ann, { from: "2026-12-14", to: "2026-12-23", limit: 2 }),
  );
  const cursor = response.next.parse(page1.data).next;
  expect(cursor).toEqual(expect.any(String));
  await run(
    "list page 2",
    surface.events(world.ann, { from: "2026-12-14", to: "2026-12-23", limit: 2, cursor }),
  );
  await run("get event", surface.event(world.ann, id));
  await run(
    "update event",
    surface.updateEvent(world.ann, id, {
      title: "Standup (moved)",
      start: at(15, 9),
      location: "Room 2",
    }),
  );
  await run(
    "update clears guests",
    surface.updateEvent(
      world.ann,
      response.event.parse(
        (
          await surface.createEvent(world.ann, {
            title: "Temp",
            start: at(16, 9),
            end: at(16, 10),
            guests: [bobAddress],
          })
        ).data,
      ).event.id,
      { clearGuests: true },
    ),
  );
}

async function inviteGuests({ surface, run, world }: Scenario, id: string): Promise<void> {
  await run(
    "invitations for the guest",
    surface.invitations(world.bob, { from: "2026-12-14", to: "2026-12-20" }),
  );
  await run(
    "invitations filtered by answer",
    surface.invitations(world.bob, { response: "accepted", from: "2026-12-14", to: "2026-12-20" }),
  );
  await run("guest opens the event", surface.event(world.bob, id));
  await run("guest answers tentative", surface.respond(world.bob, id, "tentative"));
  await run("guest answers accepted", surface.respond(world.bob, id, "accepted"));
  await run(
    "invitations filtered by accepted",
    surface.invitations(world.bob, { response: "accepted", from: "2026-12-14", to: "2026-12-20" }),
  );
  // Denied cases
  await run("denied: organizer answers", surface.respond(world.ann, id, "accepted"));
  await run("denied: guest edits", surface.updateEvent(world.bob, id, { title: "Mine now" }));
  await run("denied: guest deletes", surface.deleteEvent(world.bob, id));
  await run("denied: stranger opens the event", surface.event(world.cy, id));
  await run("denied: stranger answers", surface.respond(world.cy, id, "accepted"));
  await run("denied: other agent's calendar", surface.events(world.bob, { agent: "ann" }));
  await run(
    "denied: other agent creates on a calendar",
    surface.createEvent(world.cy, {
      title: "Nope",
      start: at(14, 9),
      end: at(14, 10),
      agent: "ann",
    }),
  );
  await run("denied: unknown agent as a member", surface.events(world.cy, { agent: "nobody" }));
}

/** Exercise the complete organizer, guest and administrator event lifecycle on one surface. */
export async function calendarScenario(surface: PlanningSurface): Promise<Step[]> {
  const scenario = await planningTrace(surface);
  const { world, run, trace } = scenario;
  const { id, weeklyId, bobAddress } = await createEvents(scenario);
  await reviseEvents(scenario, id, bobAddress);
  await inviteGuests(scenario, id);
  await invalidEvents(scenario, id);
  // Admin
  await run(
    "admin creates on a member's calendar",
    surface.createEvent(world.boss, {
      title: "Set by boss",
      start: at(17, 9),
      end: at(17, 10),
      agent: "ann",
    }),
  );
  await run(
    "admin lists a member's calendar",
    surface.events(world.boss, { agent: "ann", from: "2026-12-17", to: "2026-12-18" }),
  );
  await run("admin: unknown agent", surface.events(world.boss, { agent: "nobody" }));
  // Deletes
  await run("delete repeating event", surface.deleteEvent(world.ann, weeklyId));
  await run("delete event", surface.deleteEvent(world.ann, id));
  await run("deleted event is gone for organizer", surface.event(world.ann, id));
  await run("deleted event is gone for guest", surface.event(world.bob, id));
  await run(
    "invitations after delete",
    surface.invitations(world.bob, { from: "2026-12-14", to: "2026-12-20" }),
  );
  return trace;
}
