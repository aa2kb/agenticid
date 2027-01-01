/** Two workspaces: an identity of one can neither see nor reach, nor share, what belongs to the other. */
import { agents, users, workspaces } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "void/db";

import { createTable, listTables } from "@/server/databases/catalog";
import { createDatabase, databaseInfo, listDatabases } from "@/server/databases/databases";
import { candidates, listGrants, putGrant, revokeGrant } from "@/server/databases/grants";
import { addRow, listRows, archiveRow, getRow, updateRow } from "@/server/databases/rows";

import { memoryD1 } from "../support/memory-d1";
import { installDatabases } from "../support/stores";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const orgMembers = new Map<string, string[]>();
const failing = { on: false };
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async (orgId: string) => {
    if (failing.on) throw new Error("clerk down");
    return orgMembers.get(orgId) ?? [];
  },
}));

const now = new Date();
let n = 0;

async function seed() {
  const name = `p${++n}`;
  const workspaceId = `ws_${name}`;
  const orgId = `org_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name: `${name} Co`,
    clerkOrgId: orgId,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  const agent = async (slug: string) => {
    const id = `ag_${name}_${slug}`;
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: slug.toUpperCase(), createdAt: now });
    return { workspaceId, agentId: id };
  };
  const person = async (slug: string, member = true) => {
    const id = `us_${name}_${slug}`;
    await db.insert(users).values({
      id,
      clerkUserId: `user_${name}_${slug}`,
      email: `${slug}@${name}.test`,
      firstName: slug.toUpperCase(),
      lastName: "Person",
      createdAt: now,
      updatedAt: now,
    });
    if (member) orgMembers.set(orgId, [...(orgMembers.get(orgId) ?? []), `user_${name}_${slug}`]);
    return id;
  };
  return {
    workspaceId,
    orgId,
    ann: await agent("ann"),
    bob: await agent("bob"),
    pat: await person("pat"),
    quinn: await person("quinn"),
    outsider: await person("outsider", false),
  };
}

const problem = async (pending: PromiseLike<unknown>) => {
  const error = await Promise.resolve(pending).then(
    () => null,
    (error_: unknown) => error_ as { status: number; code: string; message: string },
  );
  expect(error, "should have been refused").not.toBeNull();
  return error!;
};

beforeEach(() => {
  installDatabases(memoryD1());
  failing.on = false;
});

describe("two workspaces stay apart", () => {
  async function setup() {
    const a = await seed();
    const b = await seed();
    const d = await createDatabase(a.ann, { name: "Orders" });
    await createTable(a.ann, d.id, {
      key: "orders",
      fields: [{ name: "note", type: "short_text" }],
    });
    const row = await addRow(a.ann, d.id, "orders", { data: { note__text: "secret" } });
    // Even a database shared with A's whole workspace stays out of B's reach.
    await putGrant(a.ann, d.id, {
      subjectType: "workspace",
      subjectId: a.workspaceId,
      role: "owner",
    });
    return { a, b, d, row };
  }

  it("another workspace's agent cannot list or open the database, its tables or its rows", async () => {
    const { b, d, row } = await setup();
    expect((await listDatabases(b.ann)).map((x) => x.id)).not.toContain(d.id);
    expect((await listDatabases(b.ann, { archived: true })).map((x) => x.id)).not.toContain(d.id);
    expect((await problem(databaseInfo(b.ann, d.id))).status).toBe(404);
    expect((await problem(listTables(b.ann, d.id))).status).toBe(404);
    expect((await problem(listRows(b.ann, d.id, "orders", {}))).status).toBe(404);
    expect((await problem(getRow(b.ann, d.id, "orders", row.id))).status).toBe(404);
  });

  it("nor write: no new rows, no edits, no archive, no comments of the other workspace's data", async () => {
    const { a, b, d, row } = await setup();
    expect(
      (await problem(addRow(b.ann, d.id, "orders", { data: { note__text: "x" } }))).status,
    ).toBe(404);
    expect(
      (
        await problem(
          updateRow(b.ann, d.id, "orders", row.id, {
            data: { note__text: "x" },
            version: row.version,
          }),
        )
      ).status,
    ).toBe(404);
    expect((await problem(archiveRow(b.ann, d.id, "orders", row.id))).status).toBe(404);
    const after = await getRow(a.ann, d.id, "orders", row.id);
    expect(after.data.note__text).toBe("secret");
    expect(after.version).toBe(row.version);
  });

  it("a person of the other workspace (same signed-in user, acting as its agent) is refused as well", async () => {
    const { b, d } = await setup();
    // B's person has a user grant nowhere in A, and A's workspace grant never reaches B's people.
    expect((await problem(databaseInfo({ ...b.ann, userId: b.pat }, d.id))).status).toBe(404);
    expect((await problem(databaseInfo({ ...b.bob, userId: b.quinn }, d.id))).status).toBe(404);
  });

  it("cannot see or change who a database is shared with, nor grant access across workspaces", async () => {
    const { a, b, d } = await setup();
    expect((await problem(listGrants(b.ann, d.id))).status).toBe(404);
    expect((await problem(candidates(b.ann, d.id))).status).toBe(404);
    for (const subject of [
      { subjectType: "agent" as const, subjectId: b.bob.agentId },
      { subjectType: "agent" as const, subjectId: b.ann.agentId },
      { subjectType: "user" as const, subjectId: b.pat },
      { subjectType: "workspace" as const, subjectId: b.workspaceId },
    ]) {
      expect(
        (await problem(putGrant(b.ann, d.id, { ...subject, role: "owner" }))).status,
        `${subject.subjectType} from the outside`,
      ).toBe(404);
    }
    // The owner of A cannot reach into B either: B's agents, people and workspace are not valid subjects of A's database.
    for (const subject of [
      { subjectType: "agent" as const, subjectId: b.ann.agentId },
      { subjectType: "user" as const, subjectId: b.pat },
      { subjectType: "workspace" as const, subjectId: b.workspaceId },
    ]) {
      const refused = await problem(putGrant(a.ann, d.id, { ...subject, role: "viewer" }));
      expect([404, 422], `${subject.subjectType} of the other workspace`).toContain(refused.status);
    }
    const grants = await listGrants(a.ann, d.id);
    for (const g of grants) {
      expect(
        (await problem(revokeGrant(b.ann, d.id, g.id))).status,
        "revoking from the outside",
      ).toBe(404);
    }
    // Nothing leaked in or out: the grants of A are what A set, and still all there.
    expect(await listGrants(a.ann, d.id)).toHaveLength(grants.length);
    expect(grants.map((g) => `${g.subject.type}:${g.subject.id}`).sort()).toEqual(
      [`agent:${a.ann.agentId}`, `workspace:${a.workspaceId}`].sort(),
    );
  });
});
