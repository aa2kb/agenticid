import { expect, it as base, vi } from "vitest";
import { z } from "zod";

import { request } from "../../../support/app";
import { openOutbox } from "../../../support/mail-test";
import { planningSurfaces } from "../../../support/planning-surfaces";
import { api, cli, seedWorld } from "../../../support/teams-world";
import { event } from "../planning/standup";
import { guestScenario } from "./guest-scenario";
import { linkOf } from "./invitation-link";
import { required } from "./required";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);
// ---- the guest's own flow, through the public API and through the CLI, with no key and no workspace membership ----
const NO_KEY = { key: "" } as const;
const guestApi = required(planningSurfaces[0]);
const guestCli = required(planningSurfaces[1]);

async function checkPublicDocumentation(): Promise<void> {
  const operation = z.object({
    security: z.array(z.unknown()),
    "x-codeSamples": z.array(z.object({ source: z.string() })),
  });
  const contract = z.object({
    paths: z.object({ "/v1/calendar/rsvp/{token}": z.object({ get: operation, post: operation }) }),
  });
  const doc = contract.parse(await (await request("/v1/openapi.json")).json());
  for (const method of ["get", "post"] as const) {
    const endpoint = doc.paths["/v1/calendar/rsvp/{token}"][method];
    expect(endpoint.security).toEqual([]);
    expect(required(endpoint["x-codeSamples"][0]).source).toContain("agenticid calendar rsvp");
  }
}
// the guest's own link: public API and CLI
it("gives the same outcome on both interfaces, without key or membership", async ({ outbox }) => {
  const byApi = await guestScenario(outbox, guestApi);
  outbox.clear();
  const byCli = await guestScenario(outbox, guestCli);
  expect(byCli.trace.map((t) => t[0])).toEqual(byApi.trace.map((t) => t[0]));
  for (const [i, row] of byApi.trace.entries()) expect(byCli.trace[i], row[0]).toEqual(row);
  expect(byCli.mail).toEqual(byApi.mail);
  const t = new Map(byApi.trace.map(([name, ok, code, data]) => [name, { ok, code, data }]));
  expect(required(t.get("view")).data).toMatchObject({
    title: "Standup",
    organizer: "Ann",
    location: "Room 2",
    notes: "Bring the plan",
    guest: "guest@example.com",
    response: "needs_response",
  });
  expect(required(t.get("answer tentative")).data).toMatchObject({ response: "tentative" });
  expect(required(t.get("answer accepted")).data).toMatchObject({ response: "accepted" });
  expect(required(t.get("view after answering")).data).toMatchObject({ response: "declined" });
  // The guest sees nothing about other guests, other events or the workspace.
  expect(JSON.stringify(required(t.get("view")).data)).not.toMatch(
    /kept@example\.com|Another event|ws_|ann\./,
  );
  expect(required(t.get("the other event's link")).data).toMatchObject({
    title: "Another event",
    guest: "lone@example.com",
  });
  expect(required(t.get("the other guest's link")).data).toMatchObject({
    guest: "kept@example.com",
  });
  expect(t.get("denied: not an answer")).toMatchObject({ ok: false, code: "invalid_request" });
  for (const denied of [
    "denied: unknown link",
    "denied: malformed link",
    "denied: removed guest",
    "denied: answer after removal",
    "denied: deleted event",
    "denied: deleted event, answer",
  ]) {
    expect(t.get(denied), denied).toMatchObject({ ok: false, code: "not_found" });
  }
});

it("the CLI takes the whole link or just the token, and needs no sign-in", async ({ outbox }) => {
  const world = await seedWorld();
  await api(world.ann, "POST", "/v1/calendar/events", event({ guests: ["guest@example.com"] }));
  const token = linkOf(outbox, 0);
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
  const withKey = await request(`/v1/calendar/rsvp/${token}`, { bearer: world.bob.key });
  expect(withKey.status).toBe(200);
  expect(z.object({ guest: z.string() }).parse(await withKey.json()).guest).toBe(
    "guest@example.com",
  );
  // Documented as public: no security requirement, and the CLI sample sits next to it.
  await checkPublicDocumentation();
});
