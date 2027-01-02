import { expect, it } from "vitest";

import type { Actor } from "./actor";
import { requireDriveSelf } from "./require-drive-self";

const actor: Actor = {
  workspaceId: "ws_1",
  workspaceSlug: "acme",
  mailDomain: "mail.example.com",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: ["drive:self"],
};

it("needs the drive scope", () => {
  expect(() => {
    requireDriveSelf(actor);
  }).not.toThrow();
  const refused: Actor = { ...actor, role: "admin", scopes: ["mail:self", "agents:write"] };
  expect(() => {
    requireDriveSelf(refused);
  }).toThrow(expect.objectContaining({ status: 403, code: "forbidden" }));
});
