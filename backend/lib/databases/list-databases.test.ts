import { expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { createDatabase } from "@/server/databases/create-database";
import { databaseInfo } from "@/server/databases/database-info";
import { listDatabases } from "@/server/databases/list-databases";
import { putGrant } from "@/server/databases/put-grant";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: vi.fn((await import("../../tests/support/members")).memberClerkIds),
}));

type Seeded = { bob: Who; asPat: Who; mineId: string; foreignId: string };

/** Databases of Bob, of Ann (one private, one shared with Pat, one with everyone) and of another team. */
async function seedDatabases(): Promise<Seeded> {
  installDatabases(memoryD1());
  const { ann, bob, pat, workspaceId } = await seedDatabaseTeam();
  const other = await seedDatabaseTeam();
  const mine = await createDatabase(bob, { name: "Mine" });
  const withPat = await createDatabase(ann, { name: "Shared with me" });
  const withAll = await createDatabase(ann, { name: "Shared with everyone" });
  await createDatabase(ann, { name: "Private to Ann" });
  const foreign = await createDatabase(other.ann, { name: "Another team" });
  await putGrant(ann, withPat.id, { subjectType: "user", subjectId: pat, role: "viewer" });
  await putGrant(ann, withAll.id, {
    subjectType: "workspace",
    subjectId: workspaceId,
    role: "editor",
  });
  return { bob, asPat: { ...bob, userId: pat }, mineId: mine.id, foreignId: foreign.id };
}

it("lists what the person owns and what is shared with them, in the active team only", async () => {
  const { bob, asPat, mineId, foreignId } = await seedDatabases();
  const listed = await listDatabases(asPat, {});
  expect(listed.map(({ name, role }) => [name, role])).toEqual([
    ["Mine", "owner"],
    ["Shared with everyone", "editor"],
    ["Shared with me", "viewer"],
  ]);
  expect(listed.find(({ id }) => id === mineId)?.scope.type).toBe("personal");
  // The agent alone does not get what was shared with the person only.
  const agents = await listDatabases(bob, {});
  expect(agents.map(({ name }) => name)).toEqual(["Mine", "Shared with everyone"]);
  expect(await refusal(databaseInfo(asPat, foreignId))).toMatchObject({ status: 404 });
});

it("gives every database the usage the sidebar shows", async () => {
  const { asPat } = await seedDatabases();
  const listed = await listDatabases(asPat, {});
  expect(listed).toHaveLength(3);
  for (const { usage } of listed) {
    expect(usage.limitBytes).toEqual(expect.any(Number));
    expect(usage.state).toEqual(expect.any(String));
  }
});
