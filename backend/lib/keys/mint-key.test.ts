import { apiKeys } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import type { Author } from "../agents/audit-entry";
import { mintKey } from "./mint-key";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

it("issues keys for active agents only, and writes nothing for others", async () => {
  const { ann, workspaceId } = await newWorld();
  const author: Author = { workspaceId, actorType: "member", actorId: "user_1" };
  const target = { id: ann.id, role: "agent", status: "suspended" } as const;
  const issued = async (): Promise<number> => db.$count(apiKeys, eq(apiKeys.agentId, ann.id));
  expect(await refusal(mintKey(author, target, { name: "New" }))).toMatchObject({
    status: 409,
    code: "agent_not_active",
    message: "Keys are issued for active agents only",
  });
  await expect(issued()).resolves.toBe(1);
  await mintKey(author, { ...target, status: "active" }, { name: "New" });
  await expect(issued()).resolves.toBe(2);
});
