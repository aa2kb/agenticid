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

async function checkGuestPermissions(world: World, id: string): Promise<void> {
  // Bob sees an invitation, not Ann's calendar.
  const invites = await api(
    world.bob,
    "GET",
    "/v1/calendar/invitations?from=2026-12-14&to=2026-12-15",
  );
  expect(response.events.parse(invites.data).events.map((entry) => entry.id)).toEqual([id]);
  expect(
    response.event.parse((await api(world.bob, "GET", `/v1/calendar/events/${id}`)).data).event,
  ).toMatchObject({
    role: "guest",
    response: "needs_response",
    can: { edit: false, delete: false, respond: true },
  });
  expect((await api(world.bob, "GET", "/v1/calendar/events?agent=ann")).status).toBe(403);
  expect((await api(world.cy, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
  expect(
    (await api(world.cy, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" }))
      .status,
  ).toBe(404);
  // A guest cannot change or delete the organizer's event.
  expect(
    (await api(world.bob, "PATCH", `/v1/calendar/events/${id}`, { title: "Mine now" })).code,
  ).toBe("guest_cannot_edit");
  expect((await api(world.bob, "DELETE", `/v1/calendar/events/${id}`)).code).toBe(
    "guest_cannot_edit",
  );
}

async function checkReplies(world: World, id: string): Promise<void> {
  // Answering, answering again, and the organizer cannot answer.
  expect(
    response.event.parse(
      (await api(world.bob, "POST", `/v1/calendar/events/${id}/respond`, { response: "tentative" }))
        .data,
    ).event.response,
  ).toBe("tentative");
  expect(
    response.event.parse(
      (await api(world.bob, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" }))
        .data,
    ).event.response,
  ).toBe("accepted");
  expect(
    (await api(world.ann, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" }))
      .code,
  ).toBe("organizer_cannot_respond");
  expect(
    response.event.parse((await api(world.ann, "GET", `/v1/calendar/events/${id}`)).data).event
      .guests[0]?.response,
  ).toBe("accepted");
  // Moving the event asks guests again.
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, {
    start: "2026-12-15T09:00:00+04:00",
  });
  expect(
    response.events.parse(
      (
        await api(
          world.bob,
          "GET",
          "/v1/calendar/invitations?response=needs_response&from=2026-12-14&to=2026-12-20",
        )
      ).data,
    ).events,
  ).toHaveLength(1);
}

describe("calendar events", () => {
  it("invites agents of the workspace; guests answer but cannot edit, and the calendar stays private", async () => {
    const world = await seedWorld();
    const bobAddress = `bob.${world.suffix}-co@mail.agenticid.cloud`;
    const made = await api(
      world.ann,
      "POST",
      "/v1/calendar/events",
      event({ guests: [bobAddress.toUpperCase(), "outside@example.com", bobAddress] }),
    );
    const id = response.event.parse(made.data).event.id;
    expect(response.event.parse(made.data).event.guests).toMatchObject([
      { email: bobAddress, agent: { slug: "bob" }, response: "needs_response", delivery: "agent" },
      { email: "outside@example.com", agent: null, delivery: "emailed" },
    ]);

    await checkGuestPermissions(world, id);
    await checkReplies(world, id);
    // The organizer cannot invite itself.
    expect(
      (
        await api(
          world.ann,
          "POST",
          "/v1/calendar/events",
          event({ guests: [`ann.${world.suffix}-co@mail.agenticid.cloud`] }),
        )
      ).status,
    ).toBe(400);
    // Deleting removes the invitation.
    await api(world.ann, "DELETE", `/v1/calendar/events/${id}`);
    expect((await api(world.bob, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
  });
});
