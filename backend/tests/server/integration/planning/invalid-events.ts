import { at } from "./at-time";
import type { Scenario } from "./planning-trace";

/** Record rejected dates, guest addresses and invalid replies on either surface. */
export async function invalidEvents({ surface, run, world }: Scenario, id: string): Promise<void> {
  await run(
    "invalid: end before start",
    surface.createEvent(world.ann, { title: "Bad", start: at(14, 9), end: at(14, 8) }),
  );
  await run(
    "invalid: end equals start",
    surface.createEvent(world.ann, { title: "Bad", start: at(14, 9), end: at(14, 9) }),
  );
  await run(
    "invalid: impossible date",
    surface.createEvent(world.ann, {
      title: "Bad",
      start: "2026-02-31T09:00:00+04:00",
      end: "2026-02-31T10:00:00+04:00",
    }),
  );
  await invalidGuests({ surface, run, world }, id);
}

async function invalidGuests(
  { surface, run, world }: Pick<Scenario, "surface" | "run" | "world">,
  id: string,
): Promise<void> {
  await run(
    "invalid: blank title",
    surface.createEvent(world.ann, { title: "  ", start: at(14, 9), end: at(14, 10) }),
  );
  await run(
    "invalid: guest is not an email",
    surface.createEvent(world.ann, {
      title: "Bad",
      start: at(14, 9),
      end: at(14, 10),
      guests: ["nope"],
    }),
  );
  await run(
    "invalid: organizer invites itself",
    surface.createEvent(world.ann, {
      title: "Bad",
      start: at(14, 9),
      end: at(14, 10),
      guests: [`ann.${world.suffix}-co@mail.agenticid.cloud`],
    }),
  );
  await run(
    "invalid: all-day end before start",
    surface.createEvent(world.ann, {
      title: "Bad",
      allDay: true,
      start: "2026-12-20",
      end: "2026-12-19",
    }),
  );
  await run("invalid: bad answer", surface.respond(world.bob, id, "maybe"));
  await run("missing event", surface.event(world.ann, "ev_missing"));
}
