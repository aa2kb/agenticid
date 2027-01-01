import { expect, it as base, vi } from "vitest";

import { icsFor } from "@/server/planning/mail/ics-for";
import { whenText } from "@/server/planning/mail/when-text";

import { openOutbox } from "../../../support/mail-test";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

type EventRow = Parameters<typeof icsFor>[0];

function checkAllDayAndCancellation(): void {
  const allDay = icsFor(
    row({
      allDay: true,
      startsAt: new Date("2026-12-19T20:00:00Z"),
      endsAt: new Date("2026-12-21T20:00:00Z"),
    }),
    {
      kind: "invite",
      organizer: { name: "Ann", address: "a@x.io" },
      guestEmail: "g@example.com",
      link: "l",
    },
  );
  expect(allDay).toContain("DTSTART;VALUE=DATE:20261220\r\n");
  expect(allDay).toContain("DTEND;VALUE=DATE:20261222\r\n");
  const canceled = icsFor(row(), {
    kind: "cancel",
    organizer: { name: "Ann", address: "a@x.io" },
    guestEmail: "g@example.com",
    link: "l",
  });
  expect(canceled).toContain("METHOD:CANCEL\r\n");
  expect(canceled).toContain("STATUS:CANCELLED\r\n");
  expect(canceled).toContain("ATTENDEE:mailto:g@example.com\r\n");
}
const row = (extra: Partial<EventRow> = {}): EventRow => ({
  id: "ce_1",
  workspaceId: "world",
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
});
// the .ics file and the words
it("escapes text and quotes the organizer's name as iCalendar asks", () => {
  const file = (name: string, extra: Partial<EventRow> = {}): string =>
    icsFor(row(extra), {
      kind: "invite",
      organizer: { name, address: "ann@mail.agenticid.cloud" },
      guestEmail: "g@example.com",
      link: "https://x.test/r",
    });
  const text = file("Ann", {
    title: String.raw`a\b;c,d`,
    location: "Floor 2; Room 4",
    notes: "x;y\r\nz",
  });
  expect(text).toContain("SUMMARY:a\\\\b\\;c\\,d\r\n");
  expect(text).toContain("LOCATION:Floor 2\\; Room 4\r\n");
  expect(text).toContain("DESCRIPTION:x\\;y\\nz\\n\\nAnswer: https://x.test/r\r\n");
  expect(file("Lee; Ann")).toContain('ORGANIZER;CN="Lee; Ann":mailto:ann@mail.agenticid.cloud\r\n');
  expect(file('Ann "A" Lee')).toContain(
    "ORGANIZER;CN=Ann 'A' Lee:mailto:ann@mail.agenticid.cloud\r\n",
  );
});

it("writes a timed, a repeating and an all-day event, and a cancellation", () => {
  const timed = icsFor(row(), {
    kind: "invite",
    organizer: { name: "Ann", address: "ann@mail.agenticid.cloud" },
    guestEmail: "g@example.com",
    link: "https://app.agenticid.cloud/rsvp/t",
  });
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
    icsFor(row({ repeat: "weekly" }), {
      kind: "update",
      organizer: { name: "Ann", address: "a@x.io" },
      guestEmail: "g@example.com",
      link: "l",
    }),
  ).toContain("RRULE:FREQ=WEEKLY\r\n");
  checkAllDayAndCancellation();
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
