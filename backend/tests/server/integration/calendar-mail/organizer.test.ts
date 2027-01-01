import { expect, it as base, vi } from "vitest";

import { openOutbox } from "../../../support/mail-test";
import type { Outbox } from "../../../support/mail-test";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { event } from "../planning/standup";
import { readEvent } from "./read-event";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

async function checkOrganizerOnly(world: World, id: string, outbox: Outbox): Promise<void> {
  // Another agent cannot touch, and so cannot mail for, the organizer's event.
  outbox.clear();
  expect(
    (
      await api(world.bob, "PATCH", `/v1/calendar/events/${id}`, {
        guests: ["x@example.com"],
      })
    ).status,
  ).toBe(404);
  expect((await api(world.bob, "DELETE", `/v1/calendar/events/${id}`)).status).toBe(404);
  expect(
    (
      await api(
        world.bob,
        "POST",
        "/v1/calendar/events?agent=ann",
        event({ guests: ["x@example.com"] }),
      )
    ).status,
  ).toBe(403);
  expect(outbox.messages).toHaveLength(0);
}
// inviting a guest outside the workspace
it("does the same in API and CLI, and only the organizer may invite", async ({ outbox }) => {
  const world = await seedWorld();
  const viaApi = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ title: "Via API", guests: ["guest@example.com"] }),
  );
  const viaCli = await cli(
    world.ann,
    "calendar",
    "events",
    "create",
    "--title",
    "Via CLI",
    "--start",
    "2026-12-14T09:00:00+04:00",
    "--end",
    "2026-12-14T09:30:00+04:00",
    "--guest",
    "guest@example.com",
  );
  expect(viaCli.ok).toBe(true);
  expect(readEvent(viaCli.data).guests).toMatchObject(
    readEvent(viaApi.data).guests.map((guest) => ({
      email: guest.email,
      delivery: guest.delivery,
    })),
  );
  expect(outbox.messages.map((m) => m.subject)).toEqual([
    "Invitation: Via API",
    "Invitation: Via CLI",
  ]);
  outbox.clear();
  const cliCancel = await cli(world.ann, "calendar", "events", "delete", readEvent(viaCli.data).id);
  expect(cliCancel.ok).toBe(true);
  expect(outbox.messages.map((m) => m.subject)).toEqual(["Canceled: Via CLI"]);
  await checkOrganizerOnly(world, readEvent(viaApi.data).id, outbox);
});
