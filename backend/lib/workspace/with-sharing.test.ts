import { databaseGrants, databases, users } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { seedWorld } from "../../tests/support/teams-world";
import { withSharing } from "./with-sharing";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

type Subject = Pick<typeof databaseGrants.$inferInsert, "subjectType" | "subjectId" | "role">;
const times = { createdAt: new Date(0), updatedAt: new Date(0) };

/** A database of Ann's, shared with the whole workspace, a team and two people, one of whom then left. */
async function sharedDatabase(): Promise<{ workspaceId: string; id: string; annId: string }> {
  const { workspaceId, suffix, ann, allAgents } = await seedWorld();
  const id = `dbs_${suffix}`;
  const database = { id, workspaceId, scopeKey: ann.id, name: "Leads", nameKey: "leads" };
  await db.insert(databases).values({ ...database, creatorAgentId: ann.id, ...times });
  const people = ["stays", "left"].map((name) => ({
    id: `us_${name}_${suffix}`,
    email: `${name}.${suffix}@example.com`,
    firstName: name === "stays" ? "Ada" : "Gone",
    ...times,
  }));
  await db.insert(users).values(people);
  const left = eq(users.id, `us_left_${suffix}`);
  await db.update(users).set({ deletedAt: new Date() }).where(left);
  const subjects: Subject[] = [
    { subjectType: "agent", subjectId: ann.id, role: "owner" },
    { subjectType: "workspace", subjectId: workspaceId, role: "viewer" },
    { subjectType: "team", subjectId: allAgents, role: "viewer" },
    ...people.map((person): Subject => ({
      subjectType: "user",
      subjectId: person.id,
      role: "viewer",
    })),
  ];
  const grants = subjects.map((subject, index) => ({
    ...subject,
    id: `dg_${suffix}_${index}`,
    workspaceId,
    databaseId: id,
    grantedByAgentId: ann.id,
    createdAt: new Date(index),
    updatedAt: new Date(index),
  }));
  await db.insert(databaseGrants).values(grants);
  return { workspaceId, id, annId: ann.id };
}

it("names the owner's members in order, without people who deleted their account", async () => {
  const { workspaceId, id, annId } = await sharedDatabase();
  const row = { id, role: "owner", creator: { id: annId, name: "Ann" } };
  const [listed] = await withSharing("database", workspaceId, [row]);
  expect(listed).toMatchObject({ ...row, sharing: { shared: true, overflow: 0 } });
  expect(listed?.sharing.owner).toMatchObject({ type: "agent", id: annId, name: "Ann" });
  expect(listed?.sharing.members.map(({ type, name }) => [type, name])).toEqual([
    ["workspace", "Everyone"],
    ["team", "All Agents"],
    ["user", "Ada"],
  ]);
});

it("shows a reader no member, and nothing of a grant in another workspace", async () => {
  const { workspaceId, id, annId } = await sharedDatabase();
  const row = { id, role: "viewer", creator: { id: annId, name: "Ann" } };
  const [read] = await withSharing("database", workspaceId, [row]);
  expect(read?.sharing).toMatchObject({ shared: true, members: [], overflow: 0 });
  const [outside] = await withSharing("database", "ws_other", [{ ...row, role: "owner" }]);
  expect(outside?.sharing).toMatchObject({
    shared: false,
    owner: { name: "Ann", avatar: null },
    members: [],
  });
});

it("asks for nothing when the list is empty", async () => {
  expect(await withSharing("repo", "ws_1", [])).toEqual([]);
});
