/**
 * Calendar and Tasks parity (issues #101 and #102): every operation runs through the HTTP API and through the real
 * CLI with identical inputs, in its own fresh workspace, and the two traces must be identical once ids, times of
 * writing and the workspace name are normalized. Denied cases are part of the trace, so they must match too.
 * Guests are agents of the workspace or an outside address, which is mailed an invitation: the mail is captured by the
 * test harness (nothing leaves the test) and both surfaces must send the same mails.
 */
import { describe, expect, it as base, vi } from "vitest";

import { openOutbox } from "../../../support/mail-test";
import type { Outbox } from "../../../support/mail-test";
import { planningSurfaces } from "../../../support/planning-surfaces";
import type { PlanningSurface } from "../../../support/planning-surfaces";
import { calendarScenario } from "./calendar-scenario";
import { tasksScenario } from "./tasks-scenario";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

function surfaceFor(name: PlanningSurface["name"]): PlanningSurface {
  const surface = planningSurfaces.find((entry) => entry.name === name);
  if (surface === undefined) throw new Error(`Missing planning surface: ${name}`);
  return surface;
}

const mailed = (outbox: Outbox): string[] =>
  outbox.messages.map(
    (message) => `${message.to.map((recipient) => recipient.email).join(",")} | ${message.subject}`,
  );

describe("Calendar and Tasks: API and CLI parity", () => {
  it("calendar: the API and the CLI give the same outcome for every step", async ({ outbox }) => {
    const byApi = await calendarScenario(surfaceFor("api"));
    const apiMail = mailed(outbox);
    outbox.clear();
    const byCli = await calendarScenario(surfaceFor("cli"));
    // The same guests are invited, told of the change and released, whichever interface the organizer used.
    expect(mailed(outbox)).toEqual(apiMail);
    expect(apiMail).toEqual(
      expect.arrayContaining([
        "outside@example.com | Invitation: Standup",
        "outside@example.com | Updated invitation: Standup (moved)",
      ]),
    );
    expect(byCli.map((entry) => entry.step)).toEqual(byApi.map((entry) => entry.step));
    for (const [index, row] of byApi.entries()) expect(byCli[index], row.step).toEqual(row);
    // The scenario really exercised both outcomes.
    expect(byApi.filter((entry) => entry.ok).length).toBeGreaterThanOrEqual(20);

    const codes = new Set(byApi.filter((entry) => !entry.ok).map((entry) => entry.code));
    for (const code of [
      "forbidden",
      "not_found",
      "invalid_request",
      "guest_cannot_edit",
      "organizer_cannot_respond",
    ]) {
      expect(codes.has(code)).toBe(true);
    }
  });

  it("tasks: the API and the CLI give the same outcome for every step, denied cases included", async () => {
    const [byApi, byCli] = [
      await tasksScenario(surfaceFor("api")),
      await tasksScenario(surfaceFor("cli")),
    ];
    expect(byCli.map((entry) => entry.step)).toEqual(byApi.map((entry) => entry.step));
    for (const [index, row] of byApi.entries()) expect(byCli[index], row.step).toEqual(row);
    expect(byApi.filter((entry) => entry.ok).length).toBeGreaterThan(30);
    const codes = new Set(byApi.filter((entry) => !entry.ok).map((entry) => entry.code));
    for (const code of [
      "forbidden",
      "not_found",
      "invalid_request",
      "list_exists",
      "invalid_assignee",
    ]) {
      expect(codes.has(code)).toBe(true);
    }
  });
});
