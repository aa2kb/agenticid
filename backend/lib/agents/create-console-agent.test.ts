import { workspaces } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { ApiProblemError } from "../api/problem";
import { createConsoleAgent } from "./create-console-agent";
import type { MemberSession } from "./create-console-agent";
import { writeAgent } from "./write-agent";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("./write-agent", () => ({ writeAgent: vi.fn() }));

const input = { firstName: "Billing", lastName: "Bot", slug: "billing-bot" };

/** The session of an admin of a new workspace. */
async function admin(): Promise<MemberSession> {
  const { workspaceId } = await newWorld();
  const orgId = `org_${workspaceId}`;
  await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, workspaceId));
  return { userId: "user_1", orgId, orgRole: "org:admin" };
}

it.each([
  [new ApiProblemError(409, "slug_taken", "x"), 409, "That address is taken"],
  [new ApiProblemError(409, "agent_limit", "x"), 409, "A team can have at most 50 agents"],
  [new ApiProblemError(422, "invalid_team", "Not a team"), 422, "Not a team"],
  [new ApiProblemError(422, "team_archived", "Archived"), 422, "Archived"],
  [new ApiProblemError(409, "mail_routing_limit", "Full"), 409, "Full"],
  [new ApiProblemError(503, "mail_routing_unavailable", "Retry"), 503, "Retry"],
])("tells the console about %o", async (problem, status, message) => {
  vi.mocked(writeAgent).mockRejectedValueOnce(problem);
  const body = { error: { code: problem.code, message } };
  await expect(createConsoleAgent(await admin(), input)).resolves.toEqual({ status, body });
});

it("passes any other failure on", async () => {
  const problem = new ApiProblemError(400, "invalid_manager", "x");
  vi.mocked(writeAgent).mockRejectedValueOnce(problem);
  await expect(createConsoleAgent(await admin(), input)).rejects.toBe(problem);
});
