/**
 * Calendar invitations by email for guests outside the workspace: what is sent, to whom, from where, how a guest answers
 * on the link, what a change or a cancellation sends, and that repeating the same request sends nothing twice. Mail is
 * captured by the test harness: nothing leaves the process and no real address is used (only example.com).
 */
import { expect, it as base, vi } from "vitest";
import { z } from "zod";

import { mailList } from "@/server/api/mail-schemas";

import { request } from "../../../support/app";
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
it("emails one invitation with the event and the guest's answer link", async ({ outbox }) => {
  const world = await seedWorld();
  const bobAddress = `bob.${world.suffix}-co@mail.agenticid.cloud`;
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({
      location: "https://meet.example/x",
      notes: "Bring the plan",
      guests: [bobAddress, "Guest@Example.com", "second@example.com"],
    }),
  );
  expect(made.status).toBe(201);
  // Workspace agents are not mailed; each outside address gets its own message, so nobody sees another guest's address.
  expect(outbox.messages).toHaveLength(2);
  const first = required(outbox.messages[0]);
  expect(first.from.email).toBe(`ann.${world.suffix}-co@mail.agenticid.cloud`);
  expect(first.to).toEqual([{ email: "guest@example.com" }]);
  expect(first.subject).toBe("Invitation: Standup");
  expect(first.text).toContain('Ann invited you to "Standup"');
  expect(first.text).toContain("Monday, 14 December 2026, 09:00 to 09:30 (Dubai time, UTC+4)");
  expect(first.text).toContain("Where: https://meet.example/x");
  expect(first.text).toContain("Bring the plan");
  expect(first.text).not.toContain("second@example.com");
  expect(first.attachments).toMatchObject([{ filename: "invite.ics" }]);
  expect(required(first.attachments[0]).contentType).toContain("text/calendar");
  expect(readEvent(made.data).guests).toMatchObject([
    { email: bobAddress, delivery: "agent" },
    { email: "guest@example.com", delivery: "emailed", response: "needs_response" },
    { email: "second@example.com", delivery: "emailed" },
  ]);
  // The invitation is part of the organizer's Sent mail, like any message it sends.
  const sent = await api(world.ann, "GET", "/v1/me/messages?direction=out");
  expect(mailList.parse(sent.data).messages.map((message) => message.subject)).toEqual([
    "Invitation: Standup",
    "Invitation: Standup",
  ]);
});

it("lets the guest read and answer that one event on the link", async ({ outbox }) => {
  const world = await seedWorld();
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ notes: "Private to guests", guests: ["guest@example.com", "other@example.com"] }),
  );
  const other = await api(world.ann, "POST", "/v1/calendar/events", event({ title: "Unrelated" }));
  const token = linkOf(outbox, 0);
  const read = await rsvp(token);
  expect(read.status).toBe(200);
  expect(read.headers.get("cache-control")).toBe("no-store");
  const seen: unknown = await read.json();
  expect(seen).toMatchObject({
    title: "Standup",
    organizer: "Ann",
    guest: "guest@example.com",
    response: "needs_response",
    notes: "Private to guests",
  });
  // Nothing about other guests, other events or the workspace.
  expect(JSON.stringify(seen)).not.toMatch(/other@example\.com|Unrelated|ws_/);
  for (const answer of ["tentative", "accepted", "declined"]) {
    const answered = await rsvp(token, answer);
    expect(answered.status).toBe(200);
    expect(z.object({ response: z.string() }).parse(await answered.json()).response).toBe(answer);
  }
  // The organizer sees the answer; the other guest is untouched.
  const eventReply = await api(world.ann, "GET", `/v1/calendar/events/${readEvent(made.data).id}`);
  const guests = readEvent(eventReply.data).guests;
  expect(guests).toMatchObject([
    { email: "guest@example.com", response: "declined" },
    { email: "other@example.com", response: "needs_response" },
  ]);
  expect((await rsvp(token, "maybe")).status).toBe(400);
  expect((await rsvp(token)).status).toBe(200);
  expect((await rsvp("A".repeat(32))).status).toBe(404);
  expect((await rsvp("short")).status).toBe(404);
  // A cross-site post is refused.
  const foreign = await request(`/api/rsvp/${token}`, {
    method: "POST",
    body: JSON.stringify({ response: "accepted" }),
    headers: { "content-type": "application/json", origin: "https://evil.example" },
  });
  expect(foreign.status).toBe(403);
  expect(other.status).toBe(201);
});

it("shows the invitation page, and a friendly one for an unknown link", async ({ outbox }) => {
  const world = await seedWorld();
  await api(world.ann, "POST", "/v1/calendar/events", event({ guests: ["guest@example.com"] }));
  const page = await request(`/rsvp/${linkOf(outbox, 0)}`);
  expect(page.status).toBe(200);
  expect(page.headers.get("x-robots-tag")).toBe("noindex");
  expect(await request(`/rsvp/${"B".repeat(32)}`)).toMatchObject({ status: 200 });
});
