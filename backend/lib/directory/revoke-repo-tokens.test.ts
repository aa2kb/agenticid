import { repos, repoTokens, users, workspaces } from "@schema";
import { expect, it, vi } from "vitest";
import { and, db, eq, isNull } from "void/db";

import { uniqueName } from "../../tests/support/unique-name";
import { deleteUser } from "./delete-user";
import { directoryWrite } from "./directory-write";
import { putMember } from "./put-member";
import type { Member } from "./put-member";
import { putOrg } from "./put-org";
import { putUser } from "./put-user";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const START = new Date("2026-05-01T10:00:00Z");
const LATER = new Date("2026-05-01T11:00:00Z");

type Company = { workspaceId: string; orgId: string; repoId: string };

async function newUser(): Promise<string> {
  const id = uniqueName("us_");
  const email = `${id}@example.test`;
  await db
    .insert(users)
    .values({ id, clerkUserId: `user_${id}`, email, createdAt: START, updatedAt: START });
  return id;
}

async function newCompany(): Promise<Company> {
  const slug = uniqueName("co");
  const company = { workspaceId: `ws_${slug}`, orgId: `org_${slug}`, repoId: `rp_${slug}` };
  const { workspaceId, orgId: clerkOrgId, repoId: id } = company;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: slug,
    mailDomain: "mail.agenticid.cloud",
    clerkOrgId,
    createdAt: START,
  });
  const owner = { ownerType: "agent" as const, ownerId: "ag_owner" };
  await db.insert(repos).values({
    id,
    workspaceId,
    name: slug,
    nameKey: slug,
    ...owner,
    createdAt: START,
    updatedAt: START,
  });
  return company;
}

/** Two companies, two people, and tokens of both people in both companies plus one agent's. */
async function newTokens(): Promise<{ ann: string; bob: string; here: Company; there: Company }> {
  const [ann, bob] = [await newUser(), await newUser()];
  const [here, there] = [await newCompany(), await newCompany()];
  const token = async (company: Company, ownerId: string): Promise<void> => {
    const id = uniqueName("rt_");
    const { workspaceId, repoId } = company;
    const ownerType = ownerId === "ag_owner" ? "agent" : "user";
    await db.insert(repoTokens).values({
      id,
      workspaceId,
      repoId,
      ownerType,
      ownerId,
      scope: "read",
      hash: id,
      prefix: "agid_git_",
      expiresAt: LATER,
      createdAt: START,
    });
  };
  for (const company of [here, there]) {
    for (const owner of [ann, bob, "ag_owner"]) await token(company, owner);
  }
  return { ann, bob, here, there };
}

/** Who still has an open token in a company. */
async function holders({ workspaceId }: Company): Promise<string[]> {
  const rows = await db
    .select()
    .from(repoTokens)
    .where(and(eq(repoTokens.workspaceId, workspaceId), isNull(repoTokens.revokedAt)));
  return rows.map((row) => row.ownerId).toSorted();
}

const everyone = (...people: string[]): string[] => ["ag_owner", ...people].toSorted();

it("ends every token of a banned or deleted user, and nobody else's", async () => {
  const { ann, bob, here, there } = await newTokens();
  const [clerkUserId, email] = [`user_${ann}`, `${ann}@example.test`];
  const state = { banned: true, locked: false, verified: true, clerkUpdatedAt: LATER };
  const names = { firstName: "Ann", lastName: "Lee" };
  const banned = await directoryWrite((tx) =>
    putUser(tx, { clerkUserId, email, ...names, ...state }),
  );
  expect(banned).toMatchObject({ id: ann, banned: true, invalidBefore: LATER });
  await expect(holders(here)).resolves.toEqual(everyone(bob));
  await expect(holders(there)).resolves.toEqual(everyone(bob));
  await directoryWrite((tx) => deleteUser(tx, `user_${bob}`, LATER));
  await expect(holders(here)).resolves.toEqual(everyone());
  await expect(holders(there)).resolves.toEqual(everyone());
});

it("ends the tokens of a person who left a company, there only", async () => {
  const { ann, bob, here, there } = await newTokens();
  const member: Member = {
    id: uniqueName("orgmem_"),
    orgId: here.orgId,
    clerkUserId: `user_${ann}`,
    role: "org:member",
    clerkUpdatedAt: START,
    deletedAt: null,
  };
  await directoryWrite((tx) => putMember(tx, member));
  await expect(holders(here)).resolves.toEqual(everyone(ann, bob));
  await directoryWrite((tx) => putMember(tx, { ...member, deletedAt: LATER }));
  await expect(holders(here)).resolves.toEqual(everyone(bob));
  await expect(holders(there)).resolves.toEqual(everyone(ann, bob));
});

it("suspends a deleted organization's workspace and ends its people's tokens", async () => {
  const { ann, bob, here, there } = await newTokens();
  const org = { id: here.orgId, name: "Acme", clerkUpdatedAt: START, deletedAt: null };
  await directoryWrite((tx) => putOrg(tx, org));
  await expect(holders(here)).resolves.toEqual(everyone(ann, bob));
  await directoryWrite((tx) => putOrg(tx, { ...org, clerkUpdatedAt: LATER, deletedAt: LATER }));
  const [workspace] = await db.select().from(workspaces).where(eq(workspaces.id, here.workspaceId));
  expect(workspace).toMatchObject({ name: "Acme", status: "suspended" });
  await expect(holders(here)).resolves.toEqual(everyone());
  await expect(holders(there)).resolves.toEqual(everyone(ann, bob));
});
