import { z } from "@hono/zod-openapi";
import { beforeEach, expect, it, vi } from "vitest";

import { cloudflareBackend } from "@/server/search/cloudflare";
import { SYNC_INTERVAL_SECONDS } from "@/server/search/instance-definition";
import { runSearchSync } from "@/server/search/sync";

import { searchOutput } from "../../../support/search-output";
import { installSearch } from "../../../support/stores";
import { api } from "../../../support/teams-world";
import { clientScenarios } from "./client-scenarios";
import { fake } from "./cloudflare-fixture";
import { installLocalSearch } from "./install-local-search";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  installLocalSearch();
});

const { seeded } = clientScenarios;
async function seedSources(
  backend: ReturnType<typeof cloudflareBackend>,
  fixture: ReturnType<typeof fake>,
): Promise<void> {
  await backend.ensure({
    kind: "drive",
    instance: "ix-aaa",
    workspaceId: "ws",
    bucket: "bucket-1",
  });
  await backend.ensure({
    kind: "records",
    instance: "ix-app",
    workspaceId: "ws",
    query: "SELECT 1",
  });
  expect(fixture.created[1]).toEqual({
    id: "ix-app",
    custom_metadata: ["kind", "updated", "revision"].map((field_name) => ({
      field_name,
      data_type: "text",
    })),
  });
  await backend.ensure({
    kind: "table",
    instance: "ix-bbb",
    workspaceId: "ws",
    d1: "customer-uuid",
    table: "orders",
    columns: ["id"],
    query: "SELECT 1",
  });
}
it("creates private instances from the registry's own ids, refreshes them every 15 minutes at most and maps chunks to hits", async () => {
  const fixture = fake();
  const backend = cloudflareBackend(fixture.binding, { tokenId: "tok" });
  await seedSources(backend, fixture);
  expect(fixture.created[0]).toMatchObject({
    id: "ix-aaa",
    type: "r2",
    source: "bucket-1",
    token_id: "tok",
    sync_interval: SYNC_INTERVAL_SECONDS,
    indexing_options: { use_ocr: true },
  });
  expect(fixture.created[2]).toMatchObject({
    id: "ix-bbb",
    type: "d1",
    source: "customer-uuid",
    token_id: "tok",
    source_params: { d1: { query: "SELECT 1", template: "labelled" } },
  });
  expect(SYNC_INTERVAL_SECONDS).toBeGreaterThanOrEqual(900);
  const hits = await backend.search({
    instances: ["ix-bbb"],
    query: "report",
    limit: 5,
    kind: "task",
  });
  expect(fixture.searches[0]).toEqual({ instance_ids: ["ix-bbb"], kind: "task" });
  const quarterlyText: unknown = expect.stringContaining("Quarterly");
  expect(hits).toEqual([
    {
      instance: "ix-bbb",
      key: "task__tk_1.md",
      score: 0.9,
      text: quarterlyText,
      at: 1_700_000_000_000,
      metadata: { kind: "task" },
    },
  ]);
});

it("refuses to name more than 10 instances in one request and turns a Cloudflare failure into a clean 503", async () => {
  const fixture = fake();
  const backend = cloudflareBackend(fixture.binding, { tokenId: "tok" });
  await expect(
    backend.search({
      instances: Array.from({ length: 11 }, (_, i) => `ix-${i}`),
      query: "x",
      limit: 5,
    }),
  ).rejects.toThrow(/at most 10/);
  fixture.fail();
  await expect(backend.search({ instances: ["ix-1"], query: "x", limit: 5 })).rejects.toMatchObject(
    { status: 503, code: "search_unavailable" },
  );
});

it("updates an instance that already exists instead of failing, without trying to change its source", async () => {
  const fixture = fake();
  const updates: Record<string, unknown>[] = [];
  fixture.binding.create = async () => {
    throw new Error("instance already exists");
  };
  fixture.binding.get = () => ({ update: async (body) => void updates.push(body) });
  await cloudflareBackend(fixture.binding, { tokenId: "tok" }).ensure({
    kind: "drive",
    instance: "ix-1",
    workspaceId: "ws",
    bucket: "b",
  });
  expect(updates).toMatchObject([{ paused: false, sync_interval: SYNC_INTERVAL_SECONDS }]);
  expect(updates[0]).not.toHaveProperty("source");
  expect(updates[0]).not.toHaveProperty("type");
});

it("reads the newest sync job with Cloudflare's UTC times, and pauses an instance", async () => {
  const fixture = fake();
  const updates: Record<string, unknown>[] = [];
  fixture.binding.get = () => ({
    update: async (body) => void updates.push(body),
    stats: async () => ({ error: 1 }),
    jobs: {
      create: async () => {},
      list: async () => ({
        result: [
          {
            started_at: "2026-12-16 10:00:00",
            ended_at: "2026-12-16 10:01:00",
            end_reason: "old",
          },
          {
            started_at: "2026-12-16 18:48:18",
            ended_at: "2026-12-16 18:49:00",
            end_reason: null,
          },
        ],
      }),
    },
  });
  const connected = searchOutput.required(
    cloudflareBackend(fixture.binding, { tokenId: "tok" }).connected,
  );
  expect(await connected.latestSync("ix-1")).toEqual({
    startedAt: Date.UTC(2026, 11, 16, 18, 48, 18),
    endedAt: Date.UTC(2026, 11, 16, 18, 49, 0),
    endReason: "",
    failedItems: 1,
  });
  await connected.pause("ix-1");
  expect(updates).toEqual([{ paused: true }]);
});

it("serves permitted records from Postgres while the item service is unavailable", async () => {
  const { workspace } = await seeded();
  const taskRefs = z
    .object({ tasks: z.array(z.object({ id: z.string() })) })
    .parse((await api(workspace.ann, "GET", "/v1/tasks")).data)
    .tasks.map((t) => `task/${t.id}`)
    .toSorted();
  await api(workspace.bob, "POST", "/v1/tasks", { title: "Secret budget" });
  const fixture = fake();
  installSearch(cloudflareBackend(fixture.binding, { tokenId: "tok" }), [workspace.workspaceId]);
  // Postgres workspace records never pass through the connected D1 or R2 service.
  await api(workspace.ann, "GET", "/v1/search?query=budget&scope=tasks");
  await runSearchSync();
  await runSearchSync();
  const out = await api(workspace.ann, "GET", "/v1/search?query=budget&scope=tasks");
  expect(out.status).toBe(200);
  expect(
    searchOutput
      .page(out.data)
      .results.map((r: { ref: string }) => r.ref)
      .toSorted(),
  ).toEqual(taskRefs);
  expect(JSON.stringify(out.data)).not.toMatch(/Secret|notmine/);
  expect(fixture.created).toHaveLength(1);
  expect(fixture.created[0]).not.toHaveProperty("source");
  expect(fixture.created[0]).not.toHaveProperty("token_id");
  expect(fixture.searches).toHaveLength(0);
});
