import { expect, it, vi } from "vitest";

import { roleChange } from "./role-change";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

it("gives a role to an active agent only", () => {
  const author = { workspaceId: "ws_1", actorType: "member", actorId: "user_1" } as const;
  const change = { role: "admin", at: new Date() } as const;
  const agent = { id: "ag_1", role: "agent" } as const;
  expect(roleChange(author, { ...agent, status: "active" }, change)).toHaveLength(2);
  expect(() => roleChange(author, { ...agent, status: "deactivated" }, change)).toThrow(
    expect.objectContaining({ status: 409, code: "agent_not_active" }),
  );
});
