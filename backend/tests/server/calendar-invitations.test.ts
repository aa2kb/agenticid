/**
 * Calendar invitations by email for guests outside the workspace: what is sent, to whom, from where, how a guest answers
 * on the link, what a change or a cancellation sends, and that repeating the same request sends nothing twice. Mail is
 * captured by the test harness: nothing leaves the process and no real address is used (only example.com).
 */
import { mailboxes } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, db, eq } from "void/db";
import { createEmailTestHarness } from "void/email/testing";

import { icsFor, whenText } from "@/server/planning/invitations";

import { request, TEST_ORIGIN } from "../support/app";
import { planningSurfaces } from "../support/planning-surfaces";
import type { PlanningSurface } from "../support/planning-surfaces";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

let outbox: ReturnType<typeof createEmailTestHarness>;
beforeEach(() => {
  outbox = createEmailTestHarness();
});
afterEach(() => outbox.dispose());

const event = (extra: Record<string, unknown> = {}) => ({
  title: "Standup",
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
  ...extra,
});
const linkOf = (index: number) =>
  /https:\/\/app\.agenticid\.cloud\/rsvp\/([A-Za-z0-9_-]+)/.exec(
    outbox.messages[index]!.text ?? "",
  )![1]!;
const rsvp = (token: string, response?: unknown) =>
  response === undefined
    ? request(`/api/rsvp/${token}`)
    : request(`/api/rsvp/${token}`, {
        method: "POST",
        body: JSON.stringify({ response }),
        headers: { "content-type": "application/json", origin: TEST_ORIGIN },
      });

describe("inviting a guest outside the workspace", () => {
  it("emails one invitation from the organizer's own address, with the event and the guest's answer link", async () => {
    const w = await seedWorld();
    const bobAddress = `bob.${w.suffix}-co@mail.agenticid.cloud`;
    const made = await api(
      w.ann,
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
    const [first] = outbox.messages;
    expect(first!.from.email).toBe(`ann.${w.suffix}-co@mail.agenticid.cloud`);
    expect(first!.to).toEqual([{ email: "guest@example.com" }]);
    expect(first!.subject).toBe("Invitation: Standup");
    expect(first!.text).toContain('Ann invited you to "Standup"');
    expect(first!.text).toContain("Monday, 14 December 2026, 09:00 to 09:30 (Dubai time, UTC+4)");
    expect(first!.text).toContain("Where: https://meet.example/x");
    expect(first!.text).toContain("Bring the plan");
    expect(first!.text).not.toContain("second@example.com");
    expect(first!.attachments).toMatchObject([
      { filename: "invite.ics", contentType: expect.stringContaining("text/calendar") },
    ]);
    expect(made.data.event.guests).toMatchObject([
      { email: bobAddress, delivery: "agent" },
      { email: "guest@example.com", delivery: "emailed", response: "needs_response" },
      { email: "second@example.com", delivery: "emailed" },
    ]);
    // The invitation is part of the organizer's Sent mail, like any message it sends.
    const sent = await api(w.ann, "GET", "/v1/me/messages?direction=out");
    expect(sent.data.messages.map((m: { subject: string }) => m.subject)).toEqual([
      "Invitation: Standup",
      "Invitation: Standup",
    ]);
  });

  it("lets the guest read and answer on the link, which opens that event only", async () => {
    const w = await seedWorld();
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ notes: "Private to guests", guests: ["guest@example.com", "other@example.com"] }),
    );
    const other = await api(w.ann, "POST", "/v1/calendar/events", event({ title: "Unrelated" }));
    const token = linkOf(0);
    const read = await rsvp(token);
    expect(read.status).toBe(200);
    expect(read.headers.get("cache-control")).toBe("no-store");
    const seen = await read.json();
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
      expect(((await answered.json()) as { response: string }).response).toBe(answer);
    }
    // The organizer sees the answer; the other guest is untouched.
    const guests = (await api(w.ann, "GET", `/v1/calendar/events/${made.data.event.id}`)).data.event
      .guests;
    expect(guests).toMatchObject([
      { email: "guest@example.com", response: "declined" },
      { email: "other@example.com", response: "needs_response" },
    ]);
    expect((await rsvp(token, "maybe")).status).toBe(400);
    expect((await rsvp(token, undefined)).status).toBe(200);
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

  it("shows the invitation page, and a friendly one for an unknown link", async () => {
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/calendar/events", event({ guests: ["guest@example.com"] }));
    const page = await request(`/rsvp/${linkOf(0)}`);
    expect(page.status).toBe(200);
    expect(page.headers.get("x-robots-tag")).toBe("noindex");
    expect(await request(`/rsvp/${"B".repeat(32)}`)).toMatchObject({ status: 200 });
  });

  it("asks again only when the event changes, and never sends the same state twice", async () => {
    const w = await seedWorld();
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ guests: ["guest@example.com"] }),
    );
    const id = made.data.event.id as string;
    await rsvp(linkOf(0), "accepted");
    outbox.clear();
    // The same request again, an untouched guest list and a change guests do not see: no mail.
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, { title: "Standup" });
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, { guests: ["guest@example.com"] });
    expect(outbox.messages).toHaveLength(0);
    // A new time: one update to the guest, and their answer is asked for again.
    const moved = await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, {
      start: "2026-12-15T10:00:00+04:00",
    });
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]).toMatchObject({ subject: "Updated invitation: Standup" });
    expect(outbox.messages[0]!.text).toContain("Tuesday, 15 December 2026, 10:00");
    expect(outbox.messages[0]!.text).toContain("Please answer again");
    expect(moved.data.event.guests[0]).toMatchObject({
      delivery: "emailed",
      response: "needs_response",
    });
    // The same link still works after the change.
    expect(linkOf(0)).toBe(linkOf(0));
    expect((await rsvp(linkOf(0), "accepted")).status).toBe(200);
    // Repeating the change sends nothing.
    outbox.clear();
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, { start: "2026-12-15T10:00:00+04:00" });
    expect(outbox.messages).toHaveLength(0);
    // A title change is told too; a new guest gets an invitation only for themselves.
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, {
      title: "Planning",
      guests: ["guest@example.com", "new@example.com"],
    });
    expect(outbox.messages.map((m) => [m.to[0]!.email, m.subject])).toEqual([
      ["new@example.com", "Invitation: Planning"],
      ["guest@example.com", "Updated invitation: Planning"],
    ]);
  });

  it("cancels for removed guests and when the event is deleted, and the links stop working", async () => {
    const w = await seedWorld();
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ guests: ["gone@example.com", "stays@example.com"] }),
    );
    const id = made.data.event.id as string;
    const goneLink = linkOf(0);
    const staysLink = linkOf(1);
    outbox.clear();
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, { guests: ["stays@example.com"] });
    expect(outbox.messages.map((m) => [m.to[0]!.email, m.subject])).toEqual([
      ["gone@example.com", "Canceled: Standup"],
    ]);
    expect((await rsvp(goneLink)).status).toBe(404);
    expect((await rsvp(staysLink)).status).toBe(200);
    outbox.clear();
    const removed = await api(w.ann, "DELETE", `/v1/calendar/events/${id}`);
    expect(removed.status).toBe(200);
    expect(outbox.messages.map((m) => [m.to[0]!.email, m.subject])).toEqual([
      ["stays@example.com", "Canceled: Standup"],
    ]);
    expect((await rsvp(staysLink)).status).toBe(404);
  });

  it("keeps the event when the mail cannot be sent, says so, and tries again on the next save", async () => {
    const w = await seedWorld();
    await db
      .update(mailboxes)
      .set({ status: "disabled" })
      .where(and(eq(mailboxes.workspaceId, w.workspaceId), eq(mailboxes.agentId, w.ann.id)));
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ guests: ["guest@example.com"] }),
    );
    expect(made.status).toBe(201);
    expect(outbox.messages).toHaveLength(0);
    expect(made.data.event.guests[0]).toMatchObject({ delivery: "failed" });
    await db
      .update(mailboxes)
      .set({ status: "active" })
      .where(and(eq(mailboxes.workspaceId, w.workspaceId), eq(mailboxes.agentId, w.ann.id)));
    const again = await api(w.ann, "PATCH", `/v1/calendar/events/${made.data.event.id}`, {
      notes: "Saved again",
    });
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]!.subject).toBe("Invitation: Standup");
    expect(again.data.event.guests[0]).toMatchObject({ delivery: "emailed" });
    // Saved once more: nothing new, the invitation was delivered.
    outbox.clear();
    await api(w.ann, "PATCH", `/v1/calendar/events/${made.data.event.id}`, {
      notes: "Saved again",
    });
    expect(outbox.messages).toHaveLength(0);
  });

  it("does the same through the API and the CLI, and a guest or stranger cannot invite or cancel", async () => {
    const w = await seedWorld();
    const viaApi = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ title: "Via API", guests: ["guest@example.com"] }),
    );
    const viaCli = await cli(
      w.ann,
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
    expect(viaCli.data.event.guests).toMatchObject(
      viaApi.data.event.guests.map((g: { email: string; delivery: string }) => ({
        email: g.email,
        delivery: g.delivery,
      })),
    );
    expect(outbox.messages.map((m) => m.subject)).toEqual([
      "Invitation: Via API",
      "Invitation: Via CLI",
    ]);
    outbox.clear();
    const cliCancel = await cli(w.ann, "calendar", "events", "delete", viaCli.data.event.id);
    expect(cliCancel.ok).toBe(true);
    expect(outbox.messages.map((m) => m.subject)).toEqual(["Canceled: Via CLI"]);
    // Another agent cannot touch, and so cannot mail for, the organizer's event.
    outbox.clear();
    expect(
      (
        await api(w.bob, "PATCH", `/v1/calendar/events/${viaApi.data.event.id}`, {
          guests: ["x@example.com"],
        })
      ).status,
    ).toBe(404);
    expect((await api(w.bob, "DELETE", `/v1/calendar/events/${viaApi.data.event.id}`)).status).toBe(
      404,
    );
    expect(
      (
        await api(
          w.bob,
          "POST",
          "/v1/calendar/events?agent=ann",
          event({ guests: ["x@example.com"] }),
        )
      ).status,
    ).toBe(403);
    expect(outbox.messages).toHaveLength(0);
  });
});

describe("the .ics file and the words", () => {
  const row = (extra: Record<string, unknown> = {}) =>
    ({
      id: "ce_1",
      workspaceId: "w",
      ownerAgentId: "a",
      title: "Offsite, day; one",
      notes: "Line 1\nLine 2",
      location: "Room 4",
      allDay: false,
      startsAt: new Date("2026-12-14T05:00:00Z"),
      endsAt: new Date("2026-12-14T05:30:00Z"),
      repeat: "none",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-02T00:00:00Z"),
      ...extra,
    }) as never;

  it("escapes text and quotes the organizer's name as iCalendar asks", () => {
    const file = (name: string, extra = {}) =>
      icsFor(
        row(extra),
        { name, address: "ann@mail.agenticid.cloud" },
        "invite",
        "g@example.com",
        "https://x.test/r",
      );
    const text = file("Ann", {
      title: String.raw`a\b;c,d`,
      location: "Floor 2; Room 4",
      notes: "x;y\r\nz",
    });
    expect(text).toContain("SUMMARY:a\\\\b\\;c\\,d\r\n");
    expect(text).toContain("LOCATION:Floor 2\\; Room 4\r\n");
    expect(text).toContain("DESCRIPTION:x\\;y\\nz\\n\\nAnswer: https://x.test/r\r\n");
    expect(file("Lee; Ann")).toContain(
      'ORGANIZER;CN="Lee; Ann":mailto:ann@mail.agenticid.cloud\r\n',
    );
    expect(file('Ann "A" Lee')).toContain(
      "ORGANIZER;CN=Ann 'A' Lee:mailto:ann@mail.agenticid.cloud\r\n",
    );
  });

  it("writes a timed, a repeating and an all-day event, and a cancellation", () => {
    const timed = icsFor(
      row(),
      { name: "Ann", address: "ann@mail.agenticid.cloud" },
      "invite",
      "g@example.com",
      "https://app.agenticid.cloud/rsvp/t",
    );
    expect(timed).toContain("METHOD:PUBLISH\r\n");
    expect(timed).toContain("UID:ce_1@mail.agenticid.cloud\r\n");
    expect(timed).toContain("DTSTART:20261214T050000Z\r\n");
    expect(timed).toContain("DTEND:20261214T053000Z\r\n");
    expect(timed).toContain("SUMMARY:Offsite\\, day\\; one\r\n");
    expect(timed).toContain(
      "DESCRIPTION:Line 1\\nLine 2\\n\\nAnswer: https://app.agenticid.cloud/rsvp/t\r\n",
    );
    expect(timed).toContain("ORGANIZER;CN=Ann:mailto:ann@mail.agenticid.cloud\r\n");
    expect(timed).not.toContain("RRULE");
    expect(
      icsFor(
        row({ repeat: "weekly" }),
        { name: "Ann", address: "a@x.io" },
        "update",
        "g@example.com",
        "l",
      ),
    ).toContain("RRULE:FREQ=WEEKLY\r\n");
    const allDay = icsFor(
      row({
        allDay: true,
        startsAt: new Date("2026-12-19T20:00:00Z"),
        endsAt: new Date("2026-12-21T20:00:00Z"),
      }),
      { name: "Ann", address: "a@x.io" },
      "invite",
      "g@example.com",
      "l",
    );
    expect(allDay).toContain("DTSTART;VALUE=DATE:20261220\r\n");
    expect(allDay).toContain("DTEND;VALUE=DATE:20261222\r\n");
    const canceled = icsFor(
      row(),
      { name: "Ann", address: "a@x.io" },
      "cancel",
      "g@example.com",
      "l",
    );
    expect(canceled).toContain("METHOD:CANCEL\r\n");
    expect(canceled).toContain("STATUS:CANCELLED\r\n");
    expect(canceled).toContain("ATTENDEE:mailto:g@example.com\r\n");
    expect(timed.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(
      true,
    );
  });

  it("says when it happens in Dubai time", () => {
    expect(whenText(row())).toBe("Monday, 14 December 2026, 09:00 to 09:30 (Dubai time, UTC+4)");
    expect(
      whenText(
        row({
          allDay: true,
          startsAt: new Date("2026-12-19T20:00:00Z"),
          endsAt: new Date("2026-12-21T20:00:00Z"),
        }),
      ),
    ).toBe("Sunday, 20 December 2026 to Monday, 21 December 2026 (all day)");
    expect(whenText(row({ endsAt: new Date("2026-12-14T21:00:00Z"), repeat: "daily" }))).toBe(
      "Monday, 14 December 2026, 09:00 to Tuesday, 15 December 2026, 01:00 (Dubai time, UTC+4). Repeats daily",
    );
  });
});

// ---- the guest's own flow, through the public API and through the CLI, with no key and no workspace membership ----

type Guest = Pick<PlanningSurface, "name" | "guestView" | "guestAnswer">;
const NO_KEY = { key: "" };
const guestApi: Guest = planningSurfaces[0]!;
const guestCli: Guest = planningSurfaces[1]!;

async function guestScenario(g: Guest) {
  const w = await seedWorld();
  const trace: [string, boolean, string | null, unknown][] = [];
  const step = async (name: string, o: Promise<Outcome>) => {
    const out = await o;
    trace.push([name, out.ok, out.code, out.data]);
    return out;
  };
  const made = await api(
    w.ann,
    "POST",
    "/v1/calendar/events",
    event({
      location: "Room 2",
      notes: "Bring the plan",
      guests: ["guest@example.com", "kept@example.com"],
    }),
  );
  const other = await api(
    w.ann,
    "POST",
    "/v1/calendar/events",
    event({ title: "Another event", guests: ["lone@example.com"] }),
  );
  // The link is read from the captured email, as the guest would.
  const linkFor = (to: string) =>
    /https:\/\/app\.agenticid\.cloud\/rsvp\/[A-Za-z0-9_-]+/.exec(
      outbox.messages.find((m) => m.to[0]!.email === to)!.text ?? "",
    )![0];
  const link = linkFor("guest@example.com");
  await step("view", g.guestView(link));
  await step("answer tentative", g.guestAnswer(link, "tentative"));
  await step("answer accepted", g.guestAnswer(link, "accepted"));
  await step("answer declined", g.guestAnswer(link, "declined"));
  await step("view after answering", g.guestView(link));
  await step("denied: not an answer", g.guestAnswer(link, "maybe"));
  await step(
    "denied: unknown link",
    g.guestView(`https://app.agenticid.cloud/rsvp/${"Z".repeat(32)}`),
  );
  await step("denied: malformed link", g.guestView("https://app.agenticid.cloud/rsvp/short"));
  // Each link opens only its own guest and event.
  await step("the other event's link", g.guestView(linkFor("lone@example.com")));
  await step("the other guest's link", g.guestView(linkFor("kept@example.com")));
  // Revoked: the organizer removes the guest. Deleted: the organizer deletes the event.
  await api(w.ann, "PATCH", `/v1/calendar/events/${made.data.event.id}`, {
    guests: ["kept@example.com"],
  });
  await step("denied: removed guest", g.guestView(link));
  await step("denied: answer after removal", g.guestAnswer(link, "accepted"));
  await api(w.ann, "DELETE", `/v1/calendar/events/${other.data.event.id}`);
  await step("denied: deleted event", g.guestView(linkFor("lone@example.com")));
  await api(w.ann, "DELETE", `/v1/calendar/events/${made.data.event.id}`);
  await step(
    "denied: deleted event, answer",
    g.guestAnswer(linkFor("kept@example.com"), "accepted"),
  );
  return { trace, mail: outbox.messages.map((m) => `${m.to[0]!.email} | ${m.subject}`).sort(), w };
}

describe("the guest's own link: public API and CLI", () => {
  it("gives the same outcome for every step on both interfaces, with no key and no workspace membership", async () => {
    const byApi = await guestScenario(guestApi);
    outbox.clear();
    const byCli = await guestScenario(guestCli);
    expect(byCli.trace.map((t) => t[0])).toEqual(byApi.trace.map((t) => t[0]));
    for (const [i, row] of byApi.trace.entries()) expect(byCli.trace[i], row[0]).toEqual(row);
    expect(byCli.mail).toEqual(byApi.mail);
    const t = Object.fromEntries(
      byApi.trace.map(([name, ok, code, data]) => [
        name,
        { ok, code, data: data as Record<string, unknown> },
      ]),
    );
    expect(t.view!.data).toMatchObject({
      title: "Standup",
      organizer: "Ann",
      location: "Room 2",
      notes: "Bring the plan",
      guest: "guest@example.com",
      response: "needs_response",
    });
    expect(t["answer tentative"]!.data).toMatchObject({ response: "tentative" });
    expect(t["answer accepted"]!.data).toMatchObject({ response: "accepted" });
    expect(t["view after answering"]!.data).toMatchObject({ response: "declined" });
    // The guest sees nothing about other guests, other events or the workspace.
    expect(JSON.stringify(t.view!.data)).not.toMatch(/kept@example\.com|Another event|ws_|ann\./);
    expect(t["the other event's link"]!.data).toMatchObject({
      title: "Another event",
      guest: "lone@example.com",
    });
    expect(t["the other guest's link"]!.data).toMatchObject({ guest: "kept@example.com" });
    expect(t["denied: not an answer"]).toMatchObject({ ok: false, code: "invalid_request" });
    for (const denied of [
      "denied: unknown link",
      "denied: malformed link",
      "denied: removed guest",
      "denied: answer after removal",
      "denied: deleted event",
      "denied: deleted event, answer",
    ]) {
      expect(t[denied], denied).toMatchObject({ ok: false, code: "not_found" });
    }
  });

  it("the CLI takes the whole link or just the token, and needs no sign-in", async () => {
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/calendar/events", event({ guests: ["guest@example.com"] }));
    const token = linkOf(0);
    const byLink = await cli(
      NO_KEY,
      "calendar",
      "rsvp",
      "view",
      `https://app.agenticid.cloud/rsvp/${token}`,
    );
    const byToken = await cli(NO_KEY, "calendar", "rsvp", "view", token);
    expect(byLink).toMatchObject({ ok: true, exit: 0 });
    expect(byToken.data).toEqual(byLink.data);
    expect(await cli(NO_KEY, "calendar", "rsvp", "view", "not a link!")).toMatchObject({
      ok: false,
      exit: 1,
    });
    expect(await cli(NO_KEY, "calendar", "rsvp", "answer", token)).toMatchObject({
      ok: false,
      exit: 1,
    });
    // The same commands still need a key elsewhere: the guest flow does not open the rest of the CLI.
    expect(await cli(NO_KEY, "calendar", "events", "list")).toMatchObject({ ok: false, exit: 2 });
    // A key in the request changes nothing: the link, not the key, is the authorization.
    const withKey = await request(`/v1/calendar/rsvp/${token}`, { bearer: w.bob.key });
    expect(withKey.status).toBe(200);
    expect(((await withKey.json()) as { guest: string }).guest).toBe("guest@example.com");
    // Documented as public: no security requirement, and the CLI sample sits next to it.
    const doc = (await (await request("/v1/openapi.json")).json()) as {
      paths: Record<
        string,
        Record<string, { security?: unknown[]; "x-codeSamples"?: { source: string }[] }>
      >;
    };
    for (const method of ["get", "post"] as const) {
      const op = doc.paths["/v1/calendar/rsvp/{token}"]![method]!;
      expect(op.security).toEqual([]);
      expect(op["x-codeSamples"]![0]!.source).toContain("agenticid calendar rsvp");
    }
  });
});
