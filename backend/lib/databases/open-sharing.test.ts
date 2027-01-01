/** An identity of one workspace can neither see nor change who a database of another is shared with. */
import { beforeEach, expect, it, vi } from "vitest";

import { candidates } from "@/server/databases/candidates";
import { listGrants } from "@/server/databases/list-grants";
import { putGrant } from "@/server/databases/put-grant";
import { revokeGrant } from "@/server/databases/revoke-grant";

import type { DatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { refusal } from "../../tests/support/refusal";
import { seedSharedOrders } from "../../tests/support/shared-orders";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: vi.fn((await import("../../tests/support/members")).memberClerkIds),
}));

const hidden = { status: 404 };

beforeEach(() => {
  installDatabases(memoryD1());
});

const subjectsOf = (team: DatabaseTeam) =>
  [
    { subjectType: "agent", subjectId: team.ann.agentId },
    { subjectType: "agent", subjectId: team.bob.agentId },
    { subjectType: "user", subjectId: team.pat },
    { subjectType: "workspace", subjectId: team.workspaceId },
  ] as const;

it("hides the grants and the candidates from another workspace", async () => {
  const { other, orders } = await seedSharedOrders();
  expect(await refusal(listGrants(other.ann, orders.databaseId))).toMatchObject(hidden);
  expect(await refusal(candidates(other.ann, orders.databaseId))).toMatchObject(hidden);
});

it("grants nothing across workspaces, from the outside or from the inside", async () => {
  const { team, other, orders } = await seedSharedOrders();
  for (const subject of subjectsOf(other)) {
    const outside = putGrant(other.ann, orders.databaseId, { ...subject, role: "owner" });
    expect(await refusal(outside), subject.subjectType).toMatchObject(hidden);
    const inside = await refusal(
      putGrant(team.ann, orders.databaseId, { ...subject, role: "viewer" }),
    );
    expect([404, 422], subject.subjectType).toContain(inside.status);
  }
});

it("revokes nothing from the outside", async () => {
  const { team, other, orders } = await seedSharedOrders();
  const grants = await listGrants(team.ann, orders.databaseId);
  for (const { id } of grants) {
    const revoked = revokeGrant(other.ann, { databaseId: orders.databaseId, grant: id });
    expect(await refusal(revoked)).toMatchObject(hidden);
  }
  const after = await listGrants(team.ann, orders.databaseId);
  expect(after.map(({ subject }) => `${subject.type}:${subject.id}`).toSorted()).toEqual([
    `agent:${team.ann.agentId}`,
    `workspace:${team.workspaceId}`,
  ]);
});
