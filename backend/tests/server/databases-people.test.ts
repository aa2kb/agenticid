/** Sharing a database with a person of the workspace or with the whole workspace, and who then gets what. */
import { agents, users, workspaces } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { memberClerkIds } from "@/server/clerk-orgs";
import { createTable } from "@/server/databases/catalog";
import { createDatabase, databaseInfo, listDatabases } from "@/server/databases/databases";
import { candidates, listGrants, putGrant, revokeGrant } from "@/server/databases/grants";
import { addRow, listRows } from "@/server/databases/rows";

import { memoryD1 } from "../support/memory-d1";
import { installDatabases } from "../support/stores";
import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: vi.fn((await import("../support/members")).memberClerkIds),
}));

const now = new Date();
const down = new Error("clerk down");

async function seed() {
  const name = uniqueName("p");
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
  const agent = async (slug: string): Promise<{ workspaceId: string; agentId: string }> => {
    const id = `ag_${name}_${slug}`;
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: slug.toUpperCase(), createdAt: now });
    return { workspaceId, agentId: id };
  };
  const person = async (slug: string, member = true): Promise<string> => {
    const id = `us_${name}_${slug}`;
    await db.insert(users).values({
      id,
      clerkUserId: `${member ? "user" : "guest"}_${name}_${slug}`,
      email: `${slug}@${name}.test`,
      firstName: slug.toUpperCase(),
      lastName: "Person",
      createdAt: now,
      updatedAt: now,
    });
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
});

describe("people and workspace grants", () => {
  it("lists the workspace members who have signed in as candidates, with the workspace", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    const c = await candidates(w.ann, d.id);
    expect(c.people.map((p) => p.id)).toEqual([w.pat, w.quinn]);
    expect(c.people[0]).toMatchObject({
      name: "PAT Person",
      email: expect.stringContaining("pat@"),
    });
    expect(c.workspace).toEqual({ id: w.workspaceId, name: expect.stringContaining("Co") });
  });

  it("keeps a database private until granted, then follows the role, then ends at once on revoke", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    const patWho = { ...w.bob, userId: w.pat };
    expect((await problem(databaseInfo(patWho, d.id))).status).toBe(404);
    expect(await listDatabases(patWho, {})).toHaveLength(0);

    const grant = await putGrant(w.ann, d.id, {
      subjectType: "user",
      subjectId: w.pat,
      role: "viewer",
    });
    expect(grant.subject).toMatchObject({
      type: "user",
      id: w.pat,
      name: "PAT Person",
      email: expect.stringContaining("pat@"),
    });
    expect((await databaseInfo(patWho, d.id)).role).toBe("viewer");
    expect(await listDatabases(patWho, {})).toHaveLength(1);
    // the person's grant is theirs: a different person acting as the same agent gets nothing from it
    expect((await problem(databaseInfo({ ...w.bob, userId: w.quinn }, d.id))).status).toBe(404);
    // and the agent they act as does not get it either
    expect((await problem(databaseInfo(w.bob, d.id))).status).toBe(404);

    await createTable(w.ann, d.id, {
      key: "orders",
      fields: [{ name: "note", type: "short_text" }],
    });
    await problem(addRow(patWho, d.id, "orders", { data: { note__text: "x" } }));
    await putGrant(w.ann, d.id, { subjectType: "user", subjectId: w.pat, role: "editor" });
    await addRow(patWho, d.id, "orders", { data: { note__text: "from pat" } });
    expect((await listRows(patWho, d.id, "orders", {})).rows).toHaveLength(1);

    await revokeGrant(w.ann, d.id, grant.id);
    expect((await problem(databaseInfo(patWho, d.id))).status).toBe(404);
  });

  it("a workspace grant reaches every agent and every signed-in member, and revokes at once", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    const grant = await putGrant(w.ann, d.id, {
      subjectType: "workspace",
      subjectId: w.workspaceId,
      role: "commenter",
    });
    expect(grant.subject).toMatchObject({ type: "workspace", id: w.workspaceId });
    expect((await databaseInfo(w.bob, d.id)).role).toBe("commenter");
    expect((await databaseInfo({ ...w.bob, userId: w.quinn }, d.id)).role).toBe("commenter");
    await revokeGrant(w.ann, d.id, grant.id);
    expect((await problem(databaseInfo(w.bob, d.id))).status).toBe(404);
  });

  it("the console's one list (#134) holds what the person owns and what is shared with them, and nothing else, in the active team only", async () => {
    const w = await seed();
    const other = await seed();
    const mine = await createDatabase(w.bob, { name: "Mine" });
    const sharedWithMe = await createDatabase(w.ann, { name: "Shared with me" });
    const sharedWithAll = await createDatabase(w.ann, { name: "Shared with everyone" });
    await createDatabase(w.ann, { name: "Private to Ann" });
    await createDatabase(other.ann, { name: "Another team" });
    await putGrant(w.ann, sharedWithMe.id, {
      subjectType: "user",
      subjectId: w.pat,
      role: "viewer",
    });
    await putGrant(w.ann, sharedWithAll.id, {
      subjectType: "workspace",
      subjectId: w.workspaceId,
      role: "editor",
    });

    const pat = { ...w.bob, userId: w.pat };
    const listed = await listDatabases(pat, {});
    expect(listed.map((d) => [d.name, d.role])).toEqual([
      ["Mine", "owner"],
      ["Shared with everyone", "editor"],
      ["Shared with me", "viewer"],
    ]);
    // The same list through the agent alone leaves out what was shared with the person only: nothing is widened.
    expect((await listDatabases(w.bob, {})).map((d) => d.name)).toEqual([
      "Mine",
      "Shared with everyone",
    ]);
    // Every row carries what the sidebar's ring needs, and tables are read per database with the same access check.
    for (const d of listed) {
      expect(d.usage).toMatchObject({ limitBytes: expect.any(Number), state: expect.any(String) });
    }
    expect(listed.find((d) => d.id === mine.id)?.scope.type).toBe("personal");
    // Another team's databases never show, for anyone acting here.
    expect(
      (await problem(databaseInfo(pat, (await listDatabases(other.ann, {}))[0]!.id))).status,
    ).toBe(404);
  });

  it("the highest of person, agent and workspace grants applies", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    await putGrant(w.ann, d.id, {
      subjectType: "workspace",
      subjectId: w.workspaceId,
      role: "viewer",
    });
    await putGrant(w.ann, d.id, { subjectType: "user", subjectId: w.pat, role: "editor" });
    expect((await databaseInfo({ ...w.bob, userId: w.pat }, d.id)).role).toBe("editor");
    expect((await databaseInfo({ ...w.bob, userId: w.quinn }, d.id)).role).toBe("viewer");
  });

  it("refuses non-members, people who never signed in, other workspaces' people and the wrong workspace id", async () => {
    const w = await seed();
    const other = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    for (const subjectId of [w.outsider, other.pat, "us_unknown"]) {
      const e = await problem(
        putGrant(w.ann, d.id, { subjectType: "user", subjectId, role: "viewer" }),
      );
      expect([e.status, e.code]).toEqual([422, "invalid_subject"]);
    }
    const wrong = await problem(
      putGrant(w.ann, d.id, {
        subjectType: "workspace",
        subjectId: other.workspaceId,
        role: "viewer",
      }),
    );
    expect([wrong.status, wrong.code]).toEqual([422, "invalid_subject"]);
    expect(await listGrants(w.ann, d.id)).toHaveLength(1); // only the creator's Owner grant
  });

  it("a person's grant does not cross workspaces, even for the same user id", async () => {
    const w = await seed();
    const other = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    await putGrant(w.ann, d.id, { subjectType: "user", subjectId: w.pat, role: "owner" });
    expect((await problem(databaseInfo({ ...other.bob, userId: w.pat }, d.id))).status).toBe(404);
  });

  it("only Owners manage grants, including person owners; the last Owner stays", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    const g = await putGrant(w.ann, d.id, {
      subjectType: "user",
      subjectId: w.pat,
      role: "editor",
    });
    const patWho = { ...w.bob, userId: w.pat };
    expect(
      (
        await problem(
          putGrant(patWho, d.id, {
            subjectType: "workspace",
            subjectId: w.workspaceId,
            role: "viewer",
          }),
        )
      ).status,
    ).toBe(403);
    await putGrant(w.ann, d.id, { subjectType: "user", subjectId: w.pat, role: "owner" });
    const wide = await putGrant(patWho, d.id, {
      subjectType: "workspace",
      subjectId: w.workspaceId,
      role: "viewer",
    });
    await revokeGrant(patWho, d.id, wide.id);
    const grants = await listGrants(patWho, d.id);
    await revokeGrant(patWho, d.id, grants.find((x) => x.subject.id === w.ann.agentId)!.id);
    const last = await problem(revokeGrant(patWho, d.id, g.id));
    expect([last.status, last.code]).toEqual([409, "last_owner"]);
  });

  it("answers 503 when the member list cannot be read", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Orders" });
    vi.mocked(memberClerkIds).mockRejectedValueOnce(down).mockRejectedValueOnce(down);
    expect((await problem(candidates(w.ann, d.id))).code).toBe("members_unavailable");
    expect(
      (
        await problem(
          putGrant(w.ann, d.id, { subjectType: "user", subjectId: w.pat, role: "viewer" }),
        )
      ).code,
    ).toBe("members_unavailable");
    expect(await db.select().from(workspaces).where(eq(workspaces.id, w.workspaceId))).toHaveLength(
      1,
    );
  });
});
