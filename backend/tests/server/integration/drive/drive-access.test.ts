/** Drive: access to the API. */
import { apiKeys, auditLog } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request } from "../../../support/app";
import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import type { DriveReply } from "./drive-reply";
import type { Person } from "./seed-drive-workspace";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, grant } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("only the owner sees a shared drive roster, with the members’ actual avatars", async () => {
  const { ann, bob, cy } = await seed();
  const id = await shared(ann);
  await grant(ann, id, { subjectId: bob.id, role: "viewer" });
  await grant(ann, id, { subjectId: cy.id, role: "editor" });
  const readSharing = async (
    person: Person,
  ): Promise<DriveReply["drives"][number]["sharing"] | undefined> =>
    (await call(person.key, "/v1/drives")).drives.find((drive) => drive.id === id)?.sharing;
  const ownerView = await readSharing(ann);
  expect(ownerView).toMatchObject({ shared: true, owner: { id: ann.id }, overflow: 0 });
  expect(ownerView?.members.find((member) => member.id === bob.id)).toMatchObject({
    id: bob.id,
    avatar: { shape: "cloud" },
  });
  expect(await readSharing(bob)).toMatchObject({
    shared: true,
    owner: { id: ann.id },
    members: [],
    overflow: 0,
  });
});

it("needs a key with the drive scope", async () => {
  const workspace = await seed();
  expect((await call(undefined, "/v1/drives")).status).toBe(401);
  expect((await call("ia_not-a-key", "/v1/drives")).status).toBe(401);
  await db.update(apiKeys).set({ scopes: "mail:self" }).where(eq(apiKeys.agentId, workspace.cy.id));
  expect((await call(workspace.cy.key, "/v1/drives")).status).toBe(403);
});

it("records who did what in the audit log", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" });
  await call(workspace.ann.key, `/v1/drives/${id}`, { method: "PATCH", body: { name: "R2" } });
  await call(workspace.ann.key, `/v1/drives/${id}/transfer`, {
    method: "POST",
    body: { agentId: workspace.bob.id },
  });
  const log = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.workspaceId, workspace.workspaceId));
  const actions = log.filter((e) => e.targetId === id).map((e) => e.action);
  expect(actions).toEqual(
    expect.arrayContaining([
      "drive.created",
      "drive.access_granted",
      "drive.renamed",
      "drive.ownership_transferred",
    ]),
  );
  expect(
    log
      .filter((e) => e.targetId === id)
      .every((e) => e.actorId === workspace.ann.id && e.actorType === "agent"),
  ).toBe(true);
});

it("documents every drive route in the OpenAPI description", async () => {
  const response = await request("/v1/openapi.json");
  const doc = z.object({ paths: z.record(z.string(), z.unknown()) }).parse(await response.json());
  for (const path of [
    "/v1/drives",
    "/v1/drives/{id}",
    "/v1/drives/{id}/nodes",
    "/v1/drives/{id}/folders",
    "/v1/drives/{id}/files",
    "/v1/drives/{id}/files/{nodeId}/content",
    "/v1/drives/{id}/grants",
    "/v1/drives/{id}/transfer",
    "/v1/drives/{id}/provision",
  ]) {
    expect(doc.paths).toHaveProperty([path]);
  }
});
