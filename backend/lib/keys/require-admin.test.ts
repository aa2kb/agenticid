import { expect, it } from "vitest";

import type { Actor } from "./actor";
import { requireAdmin } from "./require-admin";

const actor: Actor = {
  workspaceId: "ws_1",
  workspaceSlug: "acme",
  mailDomain: "mail.example.com",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: [],
  role: "admin",
};

it("lets the Admin role through, whatever the scopes of anybody else", () => {
  expect(() => {
    requireAdmin(actor);
  }).not.toThrow();
  const refused: Actor = {
    ...actor,
    role: "agent",
    scopes: ["mail:self", "drive:self", "agents:write"],
  };
  expect(() => {
    requireAdmin(refused);
  }).toThrow(expect.objectContaining({ status: 403, code: "forbidden" }));
});
