import { expect, it } from "vitest";

import type { Caller } from "../../teams/caller";
import { canViewEmail } from "./can-view-email";
import { holdsAdminKey } from "./holds-admin-key";

const agent = { id: "ag_ann" };
const colleague: Caller = {
  workspaceId: "ws_1",
  workspaceSlug: "one",
  mailDomain: "mail.example.test",
  agentId: "ag_bob",
  admin: false,
  readAll: false,
  keyAdmin: false,
  actorType: "agent",
  actorId: "ag_bob",
};
const member: Caller = { ...colleague, agentId: null, actorType: "member", actorId: "user_1" };

it("lets the agent, the Admin role and people of the console read its mail", () => {
  expect(canViewEmail({ ...colleague, agentId: agent.id }, agent)).toBe(true);
  expect(canViewEmail({ ...colleague, keyAdmin: true }, agent)).toBe(true);
  expect(canViewEmail({ ...member, readAll: true }, agent)).toBe(true);
});

it("refuses a colleague, also one who administers teams, and a person who may not read all", () => {
  expect(canViewEmail(colleague, agent)).toBe(false);
  expect(canViewEmail({ ...colleague, admin: true, readAll: true }, agent)).toBe(false);
  expect(canViewEmail(member, agent)).toBe(false);
});

it("takes only an agent with the Admin role as the holder of an Admin key", () => {
  expect(holdsAdminKey({ ...colleague, keyAdmin: true })).toBe(true);
  expect(holdsAdminKey(colleague)).toBe(false);
  expect(holdsAdminKey({ ...member, keyAdmin: true })).toBe(false);
});
