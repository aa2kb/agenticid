import { z } from "@hono/zod-openapi";
import { searchEvents } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { searchOutput } from "../../../support/search-output";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { clientScenarios } from "./client-scenarios";
import { installLocalSearch } from "./install-local-search";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  installLocalSearch();
});

const { mcp } = clientScenarios;
const event = {
  title: "Test skylark appointment",
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
};
async function seedOwner(owner: Person): Promise<void> {
  const list = searchOutput.resourceId(
    await api(owner, "POST", "/v1/tasks/lists", { name: "Test list" }),
    "list",
  );
  expect(
    (await api(owner, "POST", "/v1/tasks", { list, title: `Test skylark task ${owner.slug}` }))
      .status,
  ).toBe(201);
  expect(
    (
      await api(owner, "POST", "/v1/calendar/events", {
        ...event,
        title: `${event.title} ${owner.slug}`,
      })
    ).status,
  ).toBe(201);
}
async function verifyRole(bob: Person, ann: Person, role: "admin" | "agent"): Promise<void> {
  const search = await mcp(bob, { query: "skylark", agent: ann.id });
  if (role === "admin") {
    const response = await api(bob, "GET", `/v1/search?query=skylark&agent=${ann.id}`);
    expect(search.structuredContent).toEqual(response.data);
    expect(
      searchOutput
        .page(response.data)
        .results.map((hit: { title: string }) => hit.title)
        .toSorted(),
    ).toEqual([`${event.title} ann`, "Test skylark task ann"]);
    const events = await db.select().from(searchEvents).where(eq(searchEvents.agentId, ann.id));
    expect(events.map((row) => row.via).toSorted()).toEqual(["api", "api", "api", "mcp"]);
    expect(events.every((row) => row.actorId === bob.id)).toBe(true);
    for (const hit of searchOutput.page(response.data).results) {
      const ref = `/v1/items/resolve?ref=${encodeURIComponent(hit.ref)}`;
      const selected = await api(bob, "GET", `${ref}&agent=ann`);
      expect(
        z.object({ item: z.object({ access: z.unknown() }) }).parse(selected.data).item.access,
      ).toEqual({ read: true, comment: false });
      expect((await api(bob, "GET", `${ref}&agent=cy`)).status).toBe(404);
    }
  } else expect(search.isError).toBe(true);
  expect(
    (await api(bob, "POST", "/v1/tasks/lists?agent=ann", { name: "Test denied" })).status,
  ).toBe(403);
  expect((await api(bob, "POST", "/v1/calendar/events?agent=ann", event)).status).toBe(403);
  expect(searchOutput.resourceId(await api(bob, "GET", "/v1/me"), "agent")).toBe(bob.id);
}
describe("Admin reads without manager permissions (#255)", () => {
  it("selects the same private tasks and events in planning and search, then loses access on demotion", async () => {
    const { boss, ann, bob, cy } = await seedWorld();
    for (const owner of [ann, cy]) await seedOwner(owner);
    const reads = [
      { path: "/v1/tasks?", args: ["tasks", "list"], title: "Test skylark task ann" },
      {
        path: "/v1/calendar/events?from=2026-12-14&to=2026-12-15&",
        args: ["calendar", "events", "list", "--from", "2026-12-14", "--to", "2026-12-15"],
        title: `${event.title} ann`,
      },
      {
        path: "/v1/search?query=skylark&",
        args: ["search", "skylark"],
        title: "Test skylark task ann",
      },
    ];
    const foreign = (await seedWorld()).ann;
    for (const role of ["admin", "agent"] as const) {
      expect((await api(boss, "PATCH", `/v1/agents/${bob.id}`, { role })).status).toBe(200);
      const admin = role === "admin";
      for (const { path, args, title } of reads) {
        const rest = await api(bob, "GET", `${path}agent=${ann.id}`);
        const cmd = await cli(bob, ...args, "--agent", ann.slug);
        expect(rest.status, path).toBe(admin ? 200 : 403);
        if (admin) {
          expect(cmd.data, path).toEqual(rest.data);
          expect(JSON.stringify(rest.data), path).toContain(title);
          expect(JSON.stringify(rest.data), path).not.toContain("skylark task cy");
          expect(JSON.stringify(rest.data), path).not.toContain("skylark appointment cy");
          expect((await api(bob, "GET", `${path}agent=${foreign.id}`)).status).toBe(404);
        } else expect(cmd.code, path).toBe("forbidden");
      }
      await verifyRole(bob, ann, role);
    }
  });
});
