import { clerkOrganizations } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { uniqueName } from "../../tests/support/unique-name";
import { directoryWrite } from "./directory-write";
import { putOrg } from "./put-org";
import type { Org } from "./put-org";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const START = new Date("2026-05-01T10:00:00Z");
const LATER = new Date("2026-05-01T11:00:00Z");

const saveOrg = async (org: Org): Promise<Org | undefined> => {
  await directoryWrite((tx) => putOrg(tx, org));
  const [row] = await db.select().from(clerkOrganizations).where(eq(clerkOrganizations.id, org.id));
  return row;
};

it("ignores an older or repeated revision", async () => {
  const org = { id: uniqueName("org_"), name: "Acme", clerkUpdatedAt: LATER, deletedAt: null };
  await expect(saveOrg(org)).resolves.toEqual(org);
  await expect(saveOrg({ ...org, name: "Same" })).resolves.toEqual(org);
  await expect(saveOrg({ ...org, name: "Old", clerkUpdatedAt: START })).resolves.toEqual(org);
  const old = { ...org, clerkUpdatedAt: START, deletedAt: START };
  await expect(saveOrg(old)).resolves.toEqual(org);
});

it("keeps the name of a deleted organization and never brings it back", async () => {
  const org = { id: uniqueName("org_"), name: "Acme", clerkUpdatedAt: START, deletedAt: null };
  await saveOrg(org);
  const deletion = { ...org, name: "", clerkUpdatedAt: LATER, deletedAt: LATER };
  const deleted = { ...deletion, name: "Acme" };
  await expect(saveOrg(deletion)).resolves.toEqual(deleted);
  const revival = { ...org, clerkUpdatedAt: new Date(LATER.getTime() + 1) };
  await expect(saveOrg(revival)).resolves.toEqual(deleted);
});
