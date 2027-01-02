import { expect, it } from "vitest";

import type { Actor } from "./actor";
import { requireMailSelf } from "./require-mail-self";

const actor: Actor = {
  workspaceId: "ws_1",
  workspaceSlug: "acme",
  mailDomain: "mail.example.com",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: ["mail:self"],
};

it("needs the mail scope", () => {
  expect(() => {
    requireMailSelf(actor);
  }).not.toThrow();
  const refused: Actor = { ...actor, role: "admin", scopes: ["drive:self", "agents:write"] };
  expect(() => {
    requireMailSelf(refused);
  }).toThrow(expect.objectContaining({ status: 403, code: "forbidden" }));
});
