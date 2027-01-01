import { mailboxes } from "@schema";
import { expect, it as base, vi } from "vitest";
import { and, db, eq } from "void/db";

import { openOutbox } from "../../../support/mail-test";
import { api, seedWorld } from "../../../support/teams-world";
import { event } from "../planning/standup";
import { linkOf } from "./invitation-link";
import { readEvent } from "./read-event";
import { required } from "./required";
import { rsvp } from "./rsvp";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);
// inviting a guest outside the workspace
it("asks again only when the event changes, never twice for one state", async ({ outbox }) => {
  const world = await seedWorld();
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ guests: ["guest@example.com"] }),
  );
  const id = readEvent(made.data).id;
  const originalLink = linkOf(outbox, 0);
  await rsvp(originalLink, "accepted");
  outbox.clear();
  // The same request again, an untouched guest list and a change guests do not see: no mail.
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, { title: "Standup" });
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, { guests: ["guest@example.com"] });
  expect(outbox.messages).toHaveLength(0);
  // A new time: one update to the guest, and their answer is asked for again.
  const moved = await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, {
    start: "2026-12-15T10:00:00+04:00",
  });
  expect(outbox.messages).toHaveLength(1);
  expect(outbox.messages[0]).toMatchObject({ subject: "Updated invitation: Standup" });
  expect(required(outbox.messages[0]).text).toContain("Tuesday, 15 December 2026, 10:00");
  expect(required(outbox.messages[0]).text).toContain("Please answer again");
  expect(readEvent(moved.data).guests[0]).toMatchObject({
    delivery: "emailed",
    response: "needs_response",
  });
  // The same link still works after the change.
  expect(linkOf(outbox, 0)).toBe(originalLink);
  expect((await rsvp(linkOf(outbox, 0), "accepted")).status).toBe(200);
  // Repeating the change sends nothing.
  outbox.clear();
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, {
    start: "2026-12-15T10:00:00+04:00",
  });
  expect(outbox.messages).toHaveLength(0);
  // A title change is told too; a new guest gets an invitation only for themselves.
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, {
    title: "Planning",
    guests: ["guest@example.com", "new@example.com"],
  });
  expect(outbox.messages.map((m) => [required(m.to[0]).email, m.subject])).toEqual([
    ["new@example.com", "Invitation: Planning"],
    ["guest@example.com", "Updated invitation: Planning"],
  ]);
});

it("cancels for removed guests and deleted events, and ends the links", async ({ outbox }) => {
  const world = await seedWorld();
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ guests: ["gone@example.com", "stays@example.com"] }),
  );
  const id = readEvent(made.data).id;
  const goneLink = linkOf(outbox, 0);
  const staysLink = linkOf(outbox, 1);
  outbox.clear();
  await api(world.ann, "PATCH", `/v1/calendar/events/${id}`, { guests: ["stays@example.com"] });
  expect(outbox.messages.map((m) => [required(m.to[0]).email, m.subject])).toEqual([
    ["gone@example.com", "Canceled: Standup"],
  ]);
  expect((await rsvp(goneLink)).status).toBe(404);
  expect((await rsvp(staysLink)).status).toBe(200);
  outbox.clear();
  const removed = await api(world.ann, "DELETE", `/v1/calendar/events/${id}`);
  expect(removed.status).toBe(200);
  expect(outbox.messages.map((m) => [required(m.to[0]).email, m.subject])).toEqual([
    ["stays@example.com", "Canceled: Standup"],
  ]);
  expect((await rsvp(staysLink)).status).toBe(404);
});

it("keeps the event when mail fails, says so, and retries on next save", async ({ outbox }) => {
  const world = await seedWorld();
  await db
    .update(mailboxes)
    .set({ status: "disabled" })
    .where(and(eq(mailboxes.workspaceId, world.workspaceId), eq(mailboxes.agentId, world.ann.id)));
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ guests: ["guest@example.com"] }),
  );
  expect(made.status).toBe(201);
  expect(outbox.messages).toHaveLength(0);
  expect(readEvent(made.data).guests[0]).toMatchObject({ delivery: "failed" });
  await db
    .update(mailboxes)
    .set({ status: "active" })
    .where(and(eq(mailboxes.workspaceId, world.workspaceId), eq(mailboxes.agentId, world.ann.id)));
  const again = await api(world.ann, "PATCH", `/v1/calendar/events/${readEvent(made.data).id}`, {
    notes: "Saved again",
  });
  expect(outbox.messages).toHaveLength(1);
  expect(required(outbox.messages[0]).subject).toBe("Invitation: Standup");
  expect(readEvent(again.data).guests[0]).toMatchObject({ delivery: "emailed" });
  // Saved once more: nothing new, the invitation was delivered.
  outbox.clear();
  await api(world.ann, "PATCH", `/v1/calendar/events/${readEvent(made.data).id}`, {
    notes: "Saved again",
  });
  expect(outbox.messages).toHaveLength(0);
});
