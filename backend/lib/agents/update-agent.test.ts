import { agents } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { updateAgent } from "./update-agent";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

/** A manager with the Admin role, and the id of a colleague. */
async function team(): Promise<{ boss: Actor; id: string }> {
  const { ann, boss } = await newWorld();
  const actor = await actorForKey(`Bearer ${boss.key}`);
  if (!actor) throw new Error("The key should work");
  return { boss: actor, id: ann.id };
}

it("refuses changes to a deactivated agent, and a role for a suspended one", async () => {
  const { boss, id } = await team();
  await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, id));
  expect(await refusal(updateAgent(boss, id, { title: "Lead" }))).toMatchObject({
    status: 409,
    code: "agent_deactivated",
  });
  await db.update(agents).set({ status: "suspended" }).where(eq(agents.id, id));
  expect(await refusal(updateAgent(boss, id, { role: "admin" }))).toMatchObject({
    status: 409,
    code: "agent_not_active",
  });
  await expect(updateAgent(boss, id, { title: "Lead" })).resolves.toMatchObject({ title: "Lead" });
});

it("needs Admin for the role and a manager key for everything else", async () => {
  const { boss, id } = await team();
  const manager: Actor = { ...boss, role: "agent" };
  const admin: Actor = { ...boss, scopes: ["mail:self", "drive:self"] };
  expect(await refusal(updateAgent(manager, id, { role: "admin" }))).toMatchObject({ status: 403 });
  expect(await refusal(updateAgent(admin, id, { title: "Lead" }))).toMatchObject({ status: 403 });
  const both = updateAgent(admin, id, { role: "admin", title: "Lead" });
  expect(await refusal(both)).toMatchObject({ status: 403 });
  await expect(updateAgent(admin, id, { role: "admin" })).resolves.toMatchObject({ role: "admin" });
});
