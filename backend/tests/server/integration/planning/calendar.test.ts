import { describe, expect, it as base, vi } from "vitest";

import { openOutbox } from "../../../support/mail-test";
import { api, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { response } from "./planning-response";
import { event } from "./standup";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

async function checkInvalidEvents(world: World): Promise<void> {
  expect(
    (
      await api(
        world.ann,
        "POST",
        "/v1/calendar/events",
        event({ end: "2026-12-14T09:00:00+04:00" }),
      )
    ).code,
  ).toBe("invalid_request");
  expect(
    response.error.parse(
      (
        await api(
          world.ann,
          "POST",
          "/v1/calendar/events",
          event({ end: "2026-12-14T08:00:00+04:00" }),
        )
      ).data,
    ).error.message,
  ).toContain("End must be after start");
  expect(
    (
      await api(
        world.ann,
        "POST",
        "/v1/calendar/events",
        event({ start: "2026-02-31T09:00:00+04:00" }),
      )
    ).status,
  ).toBe(400);
  expect((await api(world.ann, "POST", "/v1/calendar/events", event({ title: "  " }))).status).toBe(
    400,
  );
  expect(
    response.error.parse(
      (await api(world.ann, "POST", "/v1/calendar/events", event({ guests: ["nope"] }))).data,
    ).error.message,
  ).toContain("not an email");
}

async function eventLifecycle(): Promise<void> {
  const world = await seedWorld();
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ location: "https://meet.example/x", notes: "Weekly" }),
  );
  expect(made.status).toBe(201);
  const id = response.event.parse(made.data).event.id;
  expect(response.event.parse(made.data).event).toMatchObject({
    title: "Standup",
    start: "2026-12-14T09:00:00+04:00",
    end: "2026-12-14T09:30:00+04:00",
    allDay: false,
    repeat: "none",
    role: "organizer",
    can: { edit: true, delete: true, respond: false },
  });
  // The same instant written in UTC reads back in Dubai time, across the date boundary.
  const late = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ title: "Late", start: "2026-12-14T21:00:00Z", end: "2026-12-14T22:00:00Z" }),
  );
  expect(response.event.parse(late.data).event).toMatchObject({
    start: "2026-12-15T01:00:00+04:00",
    end: "2026-12-15T02:00:00+04:00",
  });
  const patched = await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, {
    start: "2026-12-14T10:00:00+04:00",
  });
  expect(response.event.parse(patched.data).event).toMatchObject({
    start: "2026-12-14T10:00:00+04:00",
    end: "2026-12-14T10:30:00+04:00",
  });
  const list = await api(world.ann, "GET", "/v1/calendar/events?from=2026-12-14&to=2026-12-16");
  expect(response.events.parse(list.data).events.map((entry) => entry.title)).toEqual([
    "Standup",
    "Late",
  ]);
  expect(await api(world.ann, "DELETE", `/v1/calendar/events/${id}`)).toMatchObject({
    status: 200,
    data: { occurrencesRemoved: false },
  });
  expect((await api(world.ann, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
}

async function eventValidation(): Promise<void> {
  const world = await seedWorld();

  await checkInvalidEvents(world);
  const days = await api(world.ann, "POST", "/v1/calendar/events", {
    title: "Offsite",
    allDay: true,
    start: "2026-12-20",
    end: "2026-12-22",
  });
  expect(response.event.parse(days.data).event).toMatchObject({
    allDay: true,
    start: "2026-12-20",
    end: "2026-12-22",
  });
  expect(
    (
      await api(world.ann, "POST", "/v1/calendar/events", {
        title: "x",
        allDay: true,
        start: "2026-12-20",
        end: "2026-12-19",
      })
    ).status,
  ).toBe(400);
  // The multi-day event shows in a range that starts on its last day.
  expect(
    response.events.parse(
      (await api(world.ann, "GET", "/v1/calendar/events?from=2026-12-22&to=2026-12-23")).data,
    ).events,
  ).toHaveLength(1);
  expect(
    response.events.parse(
      (await api(world.ann, "GET", "/v1/calendar/events?from=2026-12-23&to=2026-12-24")).data,
    ).events,
  ).toHaveLength(0);
}

async function repeatedEvents(): Promise<void> {
  const world = await seedWorld();
  const made = await api(world.ann, "POST", "/v1/calendar/events", event({ repeat: "weekly" }));
  expect(
    response.events.parse(
      (await api(world.ann, "GET", "/v1/calendar/events?from=2027-03-01&to=2027-03-08")).data,
    ).events,
  ).toHaveLength(1);
  expect(
    await api(
      world.ann,
      "DELETE",
      `/v1/calendar/events/${response.event.parse(made.data).event.id}`,
    ),
  ).toMatchObject({
    data: { repeat: "weekly", occurrencesRemoved: true },
  });
}

async function adminCalendar(): Promise<void> {
  const world = await seedWorld();
  const made = await api(world.boss, "POST", "/v1/calendar/events?agent=ann", event());
  expect(made.status).toBe(201);
  expect(response.event.parse(made.data).event.organizer?.slug).toBe("ann");
  expect(
    response.events.parse(
      (await api(world.ann, "GET", "/v1/calendar/events?from=2026-12-14&to=2026-12-15")).data,
    ).events,
  ).toHaveLength(1);
  expect((await api(world.cy, "POST", "/v1/calendar/events?agent=ann", event())).status).toBe(403);
  expect((await api(world.cy, "GET", "/v1/calendar/events?agent=nobody")).status).toBe(403);
  expect((await api(world.boss, "GET", "/v1/calendar/events?agent=nobody")).status).toBe(404);
}

describe("calendar events", () => {
  it("creates, reads, edits and deletes an event, keeping times in Dubai time", eventLifecycle);

  it("validates the time range, all-day events and field limits", eventValidation);

  it("repeating events come once and say what deleting does", repeatedEvents);

  it("lets a workspace admin open and change any calendar, and no other agent", adminCalendar);
});
