import { beforeEach, expect, it, vi } from "vitest";

import { memberClerkIds } from "@/server/clerk-orgs";
import { addRow } from "@/server/databases/add-row";
import { candidates } from "@/server/databases/candidates";
import { createDatabase } from "@/server/databases/create-database";
import { listGrants } from "@/server/databases/list-grants";
import { listRows } from "@/server/databases/list-rows";
import { putGrant } from "@/server/databases/put-grant";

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

const invalid = { status: 422, code: "invalid_subject" };

beforeEach(() => {
  installDatabases(memoryD1());
});

it("enforces the role of an agent's grant", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const subject = { subjectType: "agent", subjectId: bob.agentId } as const;
  expect(await refusal(listRows(bob, orders, {}))).toMatchObject({ status: 404 });
  await putGrant(ann, orders.databaseId, { ...subject, role: "viewer" });
  const { rows } = await listRows(bob, orders, {});
  expect(rows).toHaveLength(0);
  const row = { data: { customer__text: "x" } };
  expect(await refusal(addRow(bob, orders, row))).toMatchObject({ status: 403 });
  await putGrant(ann, orders.databaseId, { ...subject, role: "editor" });
  expect(await addRow(bob, orders, row)).toMatchObject(row);
});

it("refuses agents, people and workspaces that are not of the workspace", async () => {
  const { ann, outsider } = await seedDatabaseTeam();
  const other = await seedDatabaseTeam();
  const { id } = await createDatabase(ann, { name: "Orders" });
  const subjects = [
    { subjectType: "agent", subjectId: "ag_missing" },
    { subjectType: "user", subjectId: outsider },
    { subjectType: "user", subjectId: other.pat },
    { subjectType: "user", subjectId: "us_unknown" },
    { subjectType: "workspace", subjectId: other.workspaceId },
  ] as const;
  for (const subject of subjects) {
    const refused = await refusal(putGrant(ann, id, { ...subject, role: "viewer" }));
    expect(refused, subject.subjectId).toMatchObject(invalid);
  }
  // Only the creator's Owner grant.
  expect(await listGrants(ann, id)).toHaveLength(1);
});

it("answers 503 when the member list cannot be read", async () => {
  const { ann, pat } = await seedDatabaseTeam();
  const { id } = await createDatabase(ann, { name: "Orders" });
  const down = new Error("clerk down");
  vi.mocked(memberClerkIds).mockRejectedValueOnce(down).mockRejectedValueOnce(down);
  const unavailable = { status: 503, code: "members_unavailable" };
  expect(await refusal(candidates(ann, id))).toMatchObject(unavailable);
  const grant = { subjectType: "user", subjectId: pat, role: "viewer" } as const;
  expect(await refusal(putGrant(ann, id, grant))).toMatchObject(unavailable);
  expect(await listGrants(ann, id)).toHaveLength(1);
});
