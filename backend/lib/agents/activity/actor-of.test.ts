import { expect, it } from "vitest";

import type { AgentLite } from "../../teams/agents-by-id";
import { actorOf } from "./actor-of";

const ann: AgentLite = {
  id: "ag_ann",
  slug: "ann",
  displayName: "Ann",
  status: "active",
  avatar: { shape: "cloud", eyes: "round", color: "blue" },
};

it("names an agent it knows, and gives only the id of any other actor", () => {
  const people = new Map([[ann.id, ann]]);
  const named = { type: "agent", id: "ag_ann", name: "Ann" };
  expect(actorOf(people, { actorType: "agent", actorId: "ag_ann" })).toEqual(named);
  const unknown = { type: "agent", id: "ag_gone", name: null };
  expect(actorOf(people, { actorType: "agent", actorId: "ag_gone" })).toEqual(unknown);
  const member = { type: "member", id: "user_1", name: null };
  expect(actorOf(people, { actorType: "member", actorId: "user_1" })).toEqual(member);
  const system = { type: "system", id: "", name: null };
  expect(actorOf(people, { actorType: "system", actorId: "cron" })).toEqual(system);
});
