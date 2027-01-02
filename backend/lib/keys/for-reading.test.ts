import { expect, it, vi } from "vitest";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import { actorForKey } from "./actor";
import type { Actor } from "./actor";
import { forReading } from "./for-reading";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

async function actorOf(key: string): Promise<Actor> {
  const actor = await actorForKey(`Bearer ${key}`);
  if (!actor) throw new Error("The key should work");
  return actor;
}

it("lets an Admin read for another agent and stay the caller", async () => {
  const { ann, boss } = await newWorld();
  const admin = await actorOf(boss.key);
  await expect(forReading(admin)).resolves.toBe(admin);
  await expect(forReading(admin, "boss")).resolves.toBe(admin);
  await expect(forReading(admin, ann.slug)).resolves.toEqual({ ...admin, readAgentId: ann.id });
});

it("refuses a blank choice, an unknown agent and a caller who is no Admin", async () => {
  const { ann, bob } = await newWorld();
  const actor = await actorOf(ann.key);
  await expect(forReading(actor, ann.id)).resolves.toBe(actor);
  expect(await refusal(forReading(actor, " "))).toMatchObject({
    status: 400,
    code: "invalid_request",
    message: "Choose one agent",
  });
  expect(await refusal(forReading(actor, "nobody"))).toMatchObject({ status: 404 });
  expect(await refusal(forReading(actor, bob.id))).toMatchObject({ status: 403 });
});
