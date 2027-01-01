import { expect, it, vi } from "vitest";

import { candidates } from "@/server/databases/candidates";
import { createDatabase } from "@/server/databases/create-database";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: vi.fn((await import("../../tests/support/members")).memberClerkIds),
}));

it("lists the workspace members who have signed in, with the workspace", async () => {
  installDatabases(memoryD1());
  const { ann, pat, quinn, workspaceId } = await seedDatabaseTeam();
  const { id } = await createDatabase(ann, { name: "Orders" });
  const { people, workspace } = await candidates(ann, id);
  expect(people.map((person) => person.id)).toEqual([pat, quinn]);
  expect(people[0]?.name).toBe("PAT Person");
  expect(people[0]?.email).toContain("pat@");
  expect(workspace.id).toBe(workspaceId);
  expect(workspace.name).toContain("Co");
});
