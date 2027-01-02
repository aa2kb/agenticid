import { expect, it, vi } from "vitest";

import { newWorld } from "../../../tests/support/new-world";
import { refusal } from "../../../tests/support/refusal";
import { actorForKey } from "../../keys/actor";
import { callerForActor } from "../../teams/caller";
import type { Caller } from "../../teams/caller";
import { setAvatar } from "../set-avatar";
import { getActivityEvent } from "./get-activity-event";
import { listActivity } from "./list-activity";

vi.mock("void/db", async () => (await import("../../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../tests/support/clerk")).voidEnvMock());

async function callerFor(key: string): Promise<Caller> {
  const actor = await actorForKey(`Bearer ${key}`);
  if (!actor) throw new Error("The key should work");
  return callerForActor(actor);
}

it("opens an event of the list, and refuses an agent, a type or an event that is not there", async () => {
  const { ann, bob } = await newWorld();
  const caller = await callerFor(ann.key);
  await setAvatar(caller, "ann", { shape: "star" });
  const { items } = await listActivity(caller, "ann", { type: "profile" });
  const [changed] = items;
  if (!changed) throw new Error("Expected the avatar change");
  expect(changed).toMatchObject({ type: "profile", title: "Avatar changed" });
  await expect(getActivityEvent(caller, ann.id, changed.id)).resolves.toEqual(changed);
  const missing = { status: 404, code: "not_found" };
  for (const id of ["", "email", "nothing:1", "profile:", `profile:${ann.id}`, "email:msg_1"]) {
    expect(await refusal(getActivityEvent(caller, "ann", id))).toMatchObject(missing);
  }
  expect(await refusal(getActivityEvent(caller, "nobody", changed.id))).toMatchObject(missing);
  // The event belongs to Ann, so it is not on Bob's profile.
  expect(await refusal(getActivityEvent(caller, bob.slug, changed.id))).toMatchObject(missing);
});

it("keeps searches, mail and key changes from colleagues, without saying they exist", async () => {
  const { ann, bob } = await newWorld();
  const caller = await callerFor(bob.key);
  for (const type of ["email", "search", "keys"] as const) {
    expect(await listActivity(caller, ann.slug, { type })).toEqual({ items: [], next: null });
  }
});
