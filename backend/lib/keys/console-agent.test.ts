import { workspaces } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import type { MemberSession } from "../agents/create-console-agent";
import { consoleAgent } from "./console-agent";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

/** An admin of a new workspace with agents. */
async function admin(): Promise<{ session: MemberSession; workspaceId: string; ann: string }> {
  const { workspaceId, ann } = await newWorld();
  const orgId = `org_${workspaceId}`;
  await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, workspaceId));
  return { session: { userId: "user_1", orgId, orgRole: "org:admin" }, workspaceId, ann: ann.id };
}

it("finds the agent and names the member as the author", async () => {
  const { session, workspaceId, ann } = await admin();
  await expect(consoleAgent(session, "ann")).resolves.toMatchObject({
    author: { workspaceId, actorType: "member", actorId: "user_1" },
    agent: { id: ann },
  });
});

it("refuses a session without a workspace, a member and an unknown agent", async () => {
  const { session } = await admin();
  expect(await refusal(consoleAgent({ ...session, orgId: null }, "ann"))).toMatchObject({
    status: 403,
    message: "This team is not available",
  });
  for (const orgRole of ["org:member", null]) {
    expect(await refusal(consoleAgent({ ...session, orgRole }, "ann"))).toMatchObject({
      status: 403,
      message: "Only team admins can manage keys",
    });
  }
  expect(await refusal(consoleAgent(session, "nobody"))).toMatchObject({ status: 404 });
});
