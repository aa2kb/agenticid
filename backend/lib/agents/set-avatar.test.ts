import { agents, auditLog } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import type { AvatarShape } from "@/lib/agent/avatar";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import { actorForKey } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import type { Caller } from "../teams/caller";
import { getAgentByRef } from "./get-agent-by-ref";
import { randomizeAvatar } from "./randomize-avatar";
import { setAvatar } from "./set-avatar";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

async function callerFor(key: string): Promise<Caller> {
  const actor = await actorForKey(`Bearer ${key}`);
  if (!actor) throw new Error("The key should work");
  return callerForActor(actor);
}

const changes = async (workspaceId: string): Promise<number> =>
  db.$count(auditLog, eq(auditLog.workspaceId, workspaceId));

it("refuses a colleague, an unknown look and an agent that is not there, and saves nothing", async () => {
  const { ann, bob, workspaceId } = await newWorld();
  const own = await callerFor(ann.key);
  const colleague = await callerFor(bob.key);
  const before = await getAgentByRef(own, ann.id);
  const forbidden = {
    status: 403,
    code: "forbidden",
    message: "Only the agent itself or a workspace admin can change its avatar",
  };
  expect(await refusal(setAvatar(colleague, "ann", { shape: "star" }))).toMatchObject(forbidden);
  expect(await refusal(randomizeAvatar(colleague, "ann"))).toMatchObject(forbidden);
  const pebble = "pebble" as string as AvatarShape;
  expect(await refusal(setAvatar(own, "ann", { shape: pebble }))).toMatchObject({
    status: 400,
    code: "invalid_request",
    message: "Unknown shape, eyes or color",
  });
  expect(await refusal(setAvatar(own, "nobody", { shape: "star" }))).toMatchObject({ status: 404 });
  await expect(getAgentByRef(own, ann.id)).resolves.toEqual(before);
  await expect(changes(workspaceId)).resolves.toBe(0);
});

it("leaves a deactivated agent as it was, also for an admin", async () => {
  const { ann, boss, workspaceId } = await newWorld();
  await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, ann.id));
  const admin = await callerFor(boss.key);
  const refused = { status: 409, code: "agent_deactivated" };
  expect(await refusal(setAvatar(admin, "ann", { color: "rose" }))).toMatchObject(refused);
  expect(await refusal(randomizeAvatar(admin, "ann"))).toMatchObject(refused);
  await expect(changes(workspaceId)).resolves.toBe(0);
});

it("changes the parts it is given and records the change", async () => {
  const { ann, boss, workspaceId } = await newWorld();
  const own = await callerFor(ann.key);
  await setAvatar(own, "ann", { shape: "star", eyes: "oval", color: "rose" });
  const saved = await setAvatar(await callerFor(boss.key), ann.id, { eyes: "relaxed" });
  expect(saved.avatar).toEqual({ shape: "star", eyes: "relaxed", color: "rose" });
  await expect(changes(workspaceId)).resolves.toBe(2);
});
