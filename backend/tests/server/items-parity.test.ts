/**
 * Item links and comments: the API and the CLI give the same outcome for every step, denied cases included, and an agent's
 * comments show in its activity (type `comment`) only to those who may open the item (issue #180).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStore as useDatabases } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";

import { memoryD1 } from "../support/memory-d1";
import { api, cli, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  useDatabases(memoryD1());
  useDrive(memoryStore());
});

describe("items: API and CLI parity", () => {
  it("resolves, comments, replies, edits and removes the same way on both surfaces", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Write notes" })).data.task
      .id as string;
    const ref = `task/${task}`;
    const link = `https://app.agenticid.cloud/items/${ref}`;

    const viaApi = await api(w.ann, "GET", `/v1/items/resolve?ref=${encodeURIComponent(link)}`);
    const viaCli = await cli(w.ann, "items", "resolve", link);
    expect(viaCli.ok).toBe(true);
    expect(viaCli.data).toEqual(viaApi.data);

    const added = await cli(w.ann, "items", "comments", "add", ref, "--body", "First");
    expect(added.data.comment).toMatchObject({ body: "First", parentId: null });
    const reply = await api(w.ann, "POST", "/v1/items/comments", {
      ref,
      body: "Second",
      parentId: added.data.comment.id,
    });
    expect(reply.status).toBe(201);
    const second = await cli(
      w.ann,
      "items",
      "comments",
      "add",
      ref,
      "--body",
      "Third",
      "--reply-to",
      added.data.comment.id,
    );
    expect(second.data.comment.parentId).toBe(added.data.comment.id);

    const listedCli = await cli(w.ann, "items", "comments", "list", ref, "--limit", "2");
    const listedApi = await api(
      w.ann,
      "GET",
      `/v1/items/comments?ref=${encodeURIComponent(ref)}&limit=2`,
    );
    expect(listedCli.data).toEqual(listedApi.data);
    expect(listedApi.data.next).toBeTruthy();
    const next = await cli(
      w.ann,
      "items",
      "comments",
      "list",
      ref,
      "--limit",
      "2",
      "--cursor",
      listedApi.data.next,
    );
    expect(next.data.comments).toHaveLength(1);

    expect(
      (
        await cli(
          w.ann,
          "items",
          "comments",
          "edit",
          added.data.comment.id,
          "--body",
          "First, edited",
        )
      ).data.comment,
    ).toMatchObject({ body: "First, edited" });
    expect(
      (
        await api(w.ann, "PATCH", `/v1/items/comments/${added.data.comment.id}`, {
          body: "First, again",
        })
      ).data.comment.editedAt,
    ).toBeTruthy();

    // Denied: the same code and exit on both surfaces.
    const denied = await cli(
      w.bob,
      "items",
      "comments",
      "edit",
      added.data.comment.id,
      "--body",
      "Mine now",
    );
    const deniedApi = await api(w.bob, "PATCH", `/v1/items/comments/${added.data.comment.id}`, {
      body: "Mine now",
    });
    expect(denied.ok).toBe(false);
    expect(denied.code).toBe(deniedApi.code);
    expect((await cli(w.ann, "items", "comments", "remove", added.data.comment.id)).ok).toBe(false); // --yes is required
    expect(
      await cli(w.ann, "items", "comments", "remove", added.data.comment.id, "--yes"),
    ).toMatchObject({ ok: true, data: { removed: true } });
    expect(
      (await api(w.ann, "DELETE", `/v1/items/comments/${reply.data.comment.id}`)).data,
    ).toMatchObject({ removed: true });
    expect((await cli(w.ann, "items", "resolve", "nonsense")).ok).toBe(false);
  });
});

describe("an agent's comments as activity", () => {
  it("lists them under type=comment, counted, and hides them from those who cannot open the item", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Private plans" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Write notes" })).data.task
      .id as string;
    expect(
      (
        await api(w.ann, "POST", "/v1/items/comments", {
          ref: `task/${task}`,
          body: "A note about the launch",
        })
      ).status,
    ).toBe(201);

    const own = await api(w.ann, "GET", `/v1/agents/${w.ann.id}/activity?type=comment`);
    expect(own.status).toBe(200);
    expect(own.data.events).toHaveLength(1);
    expect(own.data.events[0]).toMatchObject({ type: "comment" });
    expect(JSON.stringify(own.data.events[0])).toContain(`task/${task}`);
    expect((await api(w.ann, "GET", `/v1/agents/${w.ann.id}/profile`)).data.counts.comments).toBe(
      1,
    );
    expect((await api(w.bob, "GET", `/v1/agents/${w.ann.id}/profile`)).data.counts.comments).toBe(
      0,
    );

    // Bob cannot open Ann's private list, so the comment is not visible to him.
    const bobs = await api(w.bob, "GET", `/v1/agents/${w.ann.id}/activity?type=comment`);
    expect(bobs.data.events ?? []).toHaveLength(0);
    expect(JSON.stringify(bobs.data)).not.toContain("A note about the launch");
    // The CLI filters the same way.
    expect(
      (await cli(w.ann, "agents", "activity", w.ann.slug, "--type", "comment")).data.events,
    ).toHaveLength(1);
  });
});
