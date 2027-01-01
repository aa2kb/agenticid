import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { createDatabase } from "@/server/databases/create-database";
import { getTable } from "@/server/databases/get-table";
import type { GrantTarget } from "@/server/databases/grant-info";
import { listGrants } from "@/server/databases/list-grants";
import { putGrant } from "@/server/databases/put-grant";
import { revokeGrant } from "@/server/databases/revoke-grant";
import { updateGrant } from "@/server/databases/update-grant";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: vi.fn((await import("../../tests/support/members")).memberClerkIds),
}));

const lastOwner = { status: 409, code: "last_owner" };

beforeEach(() => {
  installDatabases(memoryD1());
});

/** The grant of an agent, as `who` sees it. */
async function grantOf(who: Who, databaseId: string, agentId: string): Promise<GrantTarget> {
  const grants = await listGrants(who, databaseId);
  const found = grants.find(({ subject }) => subject.id === agentId);
  if (!found) throw new Error(`${agentId} has no grant`);
  return { databaseId, grant: found.id };
}

it("keeps one owner, who can be replaced by another", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  const { databaseId } = await createOrders(ann);
  const { id } = await putGrant(ann, databaseId, {
    subjectType: "agent",
    subjectId: bob.agentId,
    role: "editor",
  });
  const first = await grantOf(ann, databaseId, ann.agentId);
  expect(await refusal(updateGrant(ann, first, { role: "editor" }))).toMatchObject(lastOwner);
  await updateGrant(ann, { databaseId, grant: id }, { role: "owner" });
  await revokeGrant(bob, await grantOf(bob, databaseId, ann.agentId));
  expect(await refusal(getTable(ann, databaseId, "orders"))).toMatchObject({ status: 404 });
});

it("lets only owners manage grants, people included, and keeps the last one", async () => {
  const { ann, bob, pat, workspaceId } = await seedDatabaseTeam();
  const { id: databaseId } = await createDatabase(ann, { name: "Orders" });
  const person = { ...bob, userId: pat };
  const own = { subjectType: "user", subjectId: pat } as const;
  const everyone = {
    subjectType: "workspace",
    subjectId: workspaceId,
    role: "viewer",
  } as const;
  const grant = await putGrant(ann, databaseId, { ...own, role: "editor" });
  expect(await refusal(putGrant(person, databaseId, everyone))).toMatchObject({ status: 403 });
  await putGrant(ann, databaseId, { ...own, role: "owner" });
  const wide = await putGrant(person, databaseId, everyone);
  await revokeGrant(person, { databaseId, grant: wide.id });
  await revokeGrant(person, await grantOf(person, databaseId, ann.agentId));
  const refused = await refusal(revokeGrant(person, { databaseId, grant: grant.id }));
  expect(refused).toMatchObject(lastOwner);
});
