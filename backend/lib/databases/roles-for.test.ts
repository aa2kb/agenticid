/** Who gets what from a grant to a person or to the whole workspace. */
import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { addRow } from "@/server/databases/add-row";
import { createDatabase } from "@/server/databases/create-database";
import { databaseInfo } from "@/server/databases/database-info";
import { listDatabases } from "@/server/databases/list-databases";
import { listRows } from "@/server/databases/list-rows";
import { putGrant } from "@/server/databases/put-grant";
import { revokeGrant } from "@/server/databases/revoke-grant";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import type { DatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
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

type Seeded = DatabaseTeam & { id: string; asPat: Who; asQuinn: Who };

/** Ann's database, and Bob's agent used by Pat or Quinn. */
async function seedPeople(): Promise<Seeded> {
  const team = await seedDatabaseTeam();
  const { id } = await createDatabase(team.ann, { name: "Orders" });
  const asPat = { ...team.bob, userId: team.pat };
  const asQuinn = { ...team.bob, userId: team.quinn };
  return { ...team, id, asPat, asQuinn };
}

it("keeps a database private until granted, and ends at once on revoke", async () => {
  const { ann, pat, id, asPat } = await seedPeople();
  expect(await refusal(databaseInfo(asPat, id))).toMatchObject(hidden);
  expect(await listDatabases(asPat, {})).toHaveLength(0);
  const grant = await putGrant(ann, id, { subjectType: "user", subjectId: pat, role: "viewer" });
  expect(grant.subject).toMatchObject({ type: "user", id: pat, name: "PAT Person" });
  expect(grant.subject.email).toContain("pat@");
  expect(await databaseInfo(asPat, id)).toMatchObject({ role: "viewer" });
  expect(await listDatabases(asPat, {})).toHaveLength(1);
  await revokeGrant(ann, { databaseId: id, grant: grant.id });
  expect(await refusal(databaseInfo(asPat, id))).toMatchObject(hidden);
});

it("gives a person's grant to nobody else, not even the agent they act as", async () => {
  const { ann, bob, pat, id, asQuinn } = await seedPeople();
  const other = await seedDatabaseTeam();
  await putGrant(ann, id, { subjectType: "user", subjectId: pat, role: "owner" });
  expect(await refusal(databaseInfo(asQuinn, id))).toMatchObject(hidden);
  expect(await refusal(databaseInfo(bob, id))).toMatchObject(hidden);
  // The same person in another workspace.
  expect(await refusal(databaseInfo({ ...other.bob, userId: pat }, id))).toMatchObject(hidden);
});

it("follows the person's role when they write", async () => {
  const { ann, bob, pat } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const asPat = { ...bob, userId: pat };
  const subject = { subjectType: "user", subjectId: pat } as const;
  const row = { data: { customer__text: "from pat" } };
  await putGrant(ann, orders.databaseId, { ...subject, role: "viewer" });
  expect(await refusal(addRow(asPat, orders, row))).toMatchObject({ status: 403 });
  await putGrant(ann, orders.databaseId, { ...subject, role: "editor" });
  await addRow(asPat, orders, row);
  const { rows } = await listRows(asPat, orders, {});
  expect(rows).toHaveLength(1);
});

it("reaches every agent and every signed-in member with a workspace grant", async () => {
  const { ann, bob, workspaceId, id, asQuinn } = await seedPeople();
  const grant = await putGrant(ann, id, {
    subjectType: "workspace",
    subjectId: workspaceId,
    role: "commenter",
  });
  expect(grant.subject).toMatchObject({ type: "workspace", id: workspaceId });
  expect(await databaseInfo(bob, id)).toMatchObject({ role: "commenter" });
  expect(await databaseInfo(asQuinn, id)).toMatchObject({ role: "commenter" });
  await revokeGrant(ann, { databaseId: id, grant: grant.id });
  expect(await refusal(databaseInfo(bob, id))).toMatchObject(hidden);
});

it("applies the highest of person, agent and workspace grants", async () => {
  const { ann, pat, workspaceId, id, asPat, asQuinn } = await seedPeople();
  await putGrant(ann, id, {
    subjectType: "workspace",
    subjectId: workspaceId,
    role: "viewer",
  });
  await putGrant(ann, id, { subjectType: "user", subjectId: pat, role: "editor" });
  expect(await databaseInfo(asPat, id)).toMatchObject({ role: "editor" });
  expect(await databaseInfo(asQuinn, id)).toMatchObject({ role: "viewer" });
});
