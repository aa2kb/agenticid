import { expect, it } from "vitest";

import type { Actor } from "./actor";
import { requireManager } from "./require-manager";

const actor: Actor = {
  workspaceId: "ws_1",
  workspaceSlug: "acme",
  mailDomain: "mail.example.com",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: ["agents:write"],
};

it("needs the directory scope, which the Admin role does not give", () => {
  expect(() => {
    requireManager(actor);
  }).not.toThrow();
  const refused: Actor = { ...actor, role: "admin", scopes: ["mail:self", "drive:self"] };
  expect(() => {
    requireManager(refused);
  }).toThrow(expect.objectContaining({ status: 403, code: "forbidden" }));
});
