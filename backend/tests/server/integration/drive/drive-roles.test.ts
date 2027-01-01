/** Drive: roles. */
import { driveGrants, driveNodes } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, grant, upload } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("lets a Viewer browse, open and download, and nothing else", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  expect(
    (await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" })).status,
  ).toBe(200);
  expect(
    (await call(workspace.bob.key, "/v1/drives")).drives.find((d) => d.id === id),
  ).toMatchObject({ role: "viewer", name: "Research", owner: { id: workspace.ann.id } });
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes?q=a`)).status).toBe(200);
  const download = await call(workspace.bob.key, `/v1/drives/${id}/files/${file.id}/content`);
  expect(new TextDecoder().decode(download.bytes)).toBe("hello");
  expect((await upload(workspace.bob.key, id, { name: "b.txt", content: "no" })).status).toBe(403);
  expect(
    (
      await call(workspace.bob.key, `/v1/drives/${id}/folders`, {
        method: "POST",
        body: { name: "No" },
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await call(workspace.bob.key, `/v1/drives/${id}`, {
        method: "PATCH",
        body: { name: "Mine" },
      })
    ).status,
  ).toBe(403);
  expect((await call(workspace.bob.key, `/v1/drives/${id}/grants`)).status).toBe(403);
  expect(
    (await grant(workspace.bob, id, { subjectId: workspace.cy.id, role: "viewer" })).status,
  ).toBe(403);
  expect(
    (
      await call(workspace.bob.key, `/v1/drives/${id}/transfer`, {
        method: "POST",
        body: { agentId: workspace.bob.id },
      })
    ).status,
  ).toBe(403);
  expect(
    (await call(workspace.bob.key, `/v1/drives/${id}/provision`, { method: "POST" })).status,
  ).toBe(403);
  expect(await db.select().from(driveNodes).where(eq(driveNodes.driveId, id))).toHaveLength(1);
});

it("lets an Editor also upload and create folders, but not manage access or hand the drive over", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "editor" });
  expect((await upload(workspace.bob.key, id, { name: "b.txt", content: "mine" })).status).toBe(
    201,
  );
  expect(
    (
      await call(workspace.bob.key, `/v1/drives/${id}/folders`, {
        method: "POST",
        body: { name: "Bob's" },
      })
    ).status,
  ).toBe(201);
  expect(
    (await grant(workspace.bob, id, { subjectId: workspace.cy.id, role: "viewer" })).status,
  ).toBe(403);
  expect(
    (
      await call(workspace.bob.key, `/v1/drives/${id}/transfer`, {
        method: "POST",
        body: { agentId: workspace.cy.id },
      })
    ).status,
  ).toBe(403);
  expect(
    (await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).listing.items.map((i) => i.createdBy),
  ).toEqual(["BOB", "BOB"]);
});

it("shows nobody else the drive: no listing, no search, no file, no sidebar entry", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  for (const path of [
    `/v1/drives/${id}`,
    `/v1/drives/${id}/nodes`,
    `/v1/drives/${id}/nodes?q=a`,
    `/v1/drives/${id}/files/${file.id}`,
    `/v1/drives/${id}/files/${file.id}/content`,
    `/v1/drives/${id}/grants`,
    `/v1/drives/${id}/candidates`,
  ]) {
    expect((await call(workspace.cy.key, path)).status).toBe(404);
  }
  expect((await upload(workspace.cy.key, id, { name: "c.txt", content: "x" })).status).toBe(404);
  expect((await call(workspace.cy.key, "/v1/drives")).drives.map((d) => d.id)).not.toContain(id);
});

it("stops a revoked agent at once, including previews it still has open", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  const viewerGrant = (
    await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" })
  ).grant;
  expect((await call(workspace.bob.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(
    200,
  );
  expect(
    (
      await call(workspace.ann.key, `/v1/drives/${id}/grants/${viewerGrant.id}`, {
        method: "DELETE",
      })
    ).status,
  ).toBe(200);
  expect((await call(workspace.bob.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(
    404,
  );
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(404);
  expect((await call(workspace.bob.key, "/v1/drives")).drives.map((d) => d.id)).not.toContain(id);
});

it("changes a role by granting again, and refuses grants for the owner, outsiders and unknown subjects", async () => {
  const workspace = await seed();
  const other = await seed();
  const id = await shared(workspace.ann);
  await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" });
  const changed = await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "editor" });
  expect(changed.grant).toMatchObject({
    role: "editor",
    subject: { type: "agent", id: workspace.bob.id, name: "BOB" },
  });
  expect(await db.select().from(driveGrants).where(eq(driveGrants.driveId, id))).toHaveLength(1);
  expect(
    (await grant(workspace.ann, id, { subjectId: workspace.ann.id, role: "viewer" })).status,
  ).toBe(409);
  expect((await grant(workspace.ann, id, { subjectId: other.bob.id, role: "viewer" })).status).toBe(
    422,
  );
  expect(
    (
      await grant(workspace.ann, id, {
        subjectId: "tm_unknown",
        role: "viewer",
        subjectType: "team",
      })
    ).status,
  ).toBe(422);
  expect(
    (
      await call(workspace.ann.key, `/v1/drives/${id}/grants`, {
        method: "PUT",
        body: { subjectType: "agent", subjectId: workspace.bob.id, role: "owner" },
      })
    ).status,
  ).toBe(400);
  const list = (await call(workspace.ann.key, `/v1/drives/${id}/grants`)).roster;
  expect(list.owner).toEqual({ id: workspace.ann.id, name: "ANN" });
  expect(list.grants).toHaveLength(1);
  const choices = (await call(workspace.ann.key, `/v1/drives/${id}/candidates`)).candidates;
  expect(
    choices.agents.map((agent) => agent.id).toSorted((left, right) => left.localeCompare(right)),
  ).toEqual(
    [workspace.bob.id, workspace.cy.id].toSorted((left, right) => left.localeCompare(right)),
  );
});
