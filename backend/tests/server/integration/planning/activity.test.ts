import { describe, expect, it as base, vi } from "vitest";

import { openOutbox } from "../../../support/mail-test";
import { api, seedWorld } from "../../../support/teams-world";
import { createCrew } from "./create-crew";
import { response } from "./planning-response";
import { event } from "./standup";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

async function titles(who: { key: string }, type: "calendar" | "tasks"): Promise<string[]> {
  const result = await api(who, "GET", `/v1/agents/ann/activity?type=${type}`);
  return response.activity.parse(result.data).events.map((entry) => entry.title);
}

describe("profile activity", () => {
  it("shows calendar and task actions only to those who may open the record", async () => {
    const world = await seedWorld();

    const teamId = await createCrew(world);
    const shared = response.list.parse(
      (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Launch", team: teamId })).data,
    ).list;
    const mine = response.list.parse(
      (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Private" })).data,
    ).list;
    await api(world.ann, "POST", "/v1/tasks", { list: shared.id, title: "Shared job" });
    await api(world.ann, "POST", "/v1/tasks", { list: mine.id, title: "Secret job" });
    const meeting = response.event.parse(
      (await api(world.ann, "POST", "/v1/calendar/events", event({ title: "Private meeting" })))
        .data,
    ).event;
    expect(await titles(world.ann, "tasks")).toEqual(
      expect.arrayContaining(["Created task: Shared job", "Created task: Secret job"]),
    );
    expect(await titles(world.bob, "tasks")).toEqual(
      expect.arrayContaining(["Created task: Shared job", "Created list: Launch"]),
    );
    expect(await titles(world.bob, "tasks")).not.toContain("Created task: Secret job");
    expect(await titles(world.cy, "tasks")).toEqual([]);
    expect(await titles(world.bob, "calendar")).toEqual([]);
    expect(await titles(world.ann, "calendar")).toEqual(["Created event: Private meeting"]);
    expect(await titles(world.boss, "calendar")).toEqual(["Created event: Private meeting"]);
    // Counts follow the same filter.
    expect(
      response.counts.parse((await api(world.bob, "GET", "/v1/agents/ann/profile")).data).counts,
    ).toMatchObject({
      calendar: 0,
      tasks: 2,
    });
    expect(
      response.counts.parse((await api(world.ann, "GET", "/v1/agents/ann/profile")).data).counts,
    ).toMatchObject({
      calendar: 1,
      tasks: 4,
    });
    // Deleted records leave the activity.
    await api(world.ann, "DELETE", `/v1/calendar/events/${meeting.id}`);
    expect(await titles(world.ann, "calendar")).toEqual([]);
    // Bob leaves: the shared task activity goes with the access.
    await api(world.ann, "DELETE", `/v1/teams/${teamId}/members/${world.bob.id}`);
    expect(await titles(world.bob, "tasks")).toEqual([]);
  });
});
