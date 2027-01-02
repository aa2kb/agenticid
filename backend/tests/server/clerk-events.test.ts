import { createHmac, randomBytes } from "node:crypto";

import { ClerkAPIResponseError } from "@clerk/backend/errors";
import {
  clerkOrganizations,
  clerkMemberships,
  users,
  workspaces,
  repos,
  repoTokens,
} from "@schema";
import { vi, it, expect, afterEach } from "vitest";
import { db, eq } from "void/db";

import { APP_URL } from "@/lib/brand";
import { apiDocument } from "@/server/api/api-document";
import { clerkEvent } from "@/server/clerk-events";
import { findUser } from "@/server/directory/find-user";
import { membership } from "@/server/directory/membership";
import { createToken } from "@/server/repos/create-token";
import { userForSession } from "@/server/users";

import { request } from "../support/app";
import { testEnv, sessionToken } from "../support/clerk";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
const remote = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserList: vi.fn(),
  getOrganizationList: vi.fn(),
  getOrganizationMembershipList: vi.fn(),
}));
vi.mock("@clerk/backend", async (original) => {
  const real = (await import("../support/clerk-backend")).clerkBackendMock(await original());
  return {
    ...real,
    createClerkClient: (args: Parameters<typeof real.createClerkClient>[0]) => ({
      ...real.createClerkClient(args),
      users: remote,
      organizations: remote,
    }),
  };
});
const key = randomBytes(32);
const instance = "ins_test";
const credentials = {
  CLERK_INSTANCE_ID: instance,
  CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${key.toString("base64")}`,
};
const env = Object.assign(testEnv, credentials);
const url = `${APP_URL}/api/webhooks/clerk`;
const start = Date.now() - 20_000;
const missing = (): ClerkAPIResponseError =>
  new ClerkAPIResponseError("missing", {
    status: 404,
    data: [{ code: "resource_not_found", message: "missing" }],
  });
const person = (id: string, at = start) => ({
  id,
  firstName: "Ada",
  lastName: "L",
  banned: false,
  locked: false,
  updatedAt: at,
  primaryEmailAddress: { emailAddress: `${id}@example.test`, verification: { status: "verified" } },
});
const data = (id: string, at = start) => ({
  id,
  first_name: "Ada",
  last_name: "L",
  banned: false,
  locked: false,
  updated_at: at,
  primary_email_address_id: "primary",
  email_addresses: [
    { id: "other", email_address: "other@example.test" },
    { id: "primary", email_address: `${id}@example.test`, verification: { status: "verified" } },
  ],
});
function signed(
  type: string,
  body: unknown,
  changes: {
    instance?: string;
    age?: number;
    tamper?: boolean;
    timestamp?: number | undefined;
    url?: string;
  } = {},
): Request<unknown, CfProperties> {
  const text = JSON.stringify({
    type,
    data: body,
    timestamp: changes.timestamp ?? Date.now(),
    instance_id: changes.instance ?? instance,
  });
  const id = `msg_${crypto.randomUUID()}`;
  const ts = String(Math.floor(Date.now() / 1000) - (changes.age ?? 0));
  const sig = createHmac("sha256", key).update([id, ts, text].join(".")).digest("base64");
  return new Request(changes.url ?? url, {
    method: "POST",
    body: text + (changes.tamper ? " " : ""),
    headers: {
      "svix-id": id,
      "svix-timestamp": ts,
      "svix-signature": `v1,${sig}`,
      "content-type": "application/json",
    },
  });
}
async function send(type: string, body: unknown, at?: number): Promise<void> {
  expect((await clerkEvent(signed(type, body, { timestamp: at }))).status).toBe(200);
}
afterEach(() => {
  Object.assign(env, credentials);
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("rejects unsigned, changed, stale, large, foreign and plaintext requests before work", async () => {
  expect(apiDocument().paths?.["/api/webhooks/clerk"]?.post).toMatchObject({
    security: [],
    "x-cli": false,
  });
  for (const req of [
    new Request(url, { method: "POST" }),
    ...[
      { age: 303 },
      { age: -310 },
      { tamper: true },
      { instance: "ins_other" },
      { url: url.replace("https", "http") },
    ].map((c) => signed("user.created", data("user_fake"), c)),
    signed("user.created", { id: "a".repeat(262_145) }),
  ]) {
    expect((await clerkEvent(req)).status).toBe(400);
  }
  env.CLERK_WEBHOOK_SIGNING_SECRET = "";
  expect((await clerkEvent(signed("user.created", data("user_fake")))).status).toBe(503);
  expect(remote.getUser).not.toHaveBeenCalled();
  expect(await db.select().from(users)).toHaveLength(0);
});
it("uses live details for an unknown id, handles repeats and never applies a stale session or event", async () => {
  const id = "user_a";
  remote.getUser.mockResolvedValueOnce(person(id));
  const req = signed("user.created", { ...data(id), first_name: "wrong" });
  expect(
    (
      await clerkEvent(
        new Request(req.url, {
          headers: req.headers,
          method: "POST",
          body: await req.clone().text(),
        }),
      )
    ).status,
  ).toBe(200);
  await clerkEvent(req);
  expect(remote.getUser).toHaveBeenCalledTimes(1);
  expect(await findUser(id)).toMatchObject({ firstName: "Ada", email: `${id}@example.test` });
  await send("user.updated", { ...data(id, start + 100), first_name: "Grace", locked: true });
  await send("user.updated", data(id, start + 20));
  const claims = {
    clerkUserId: id,
    email: "old@example.test",
    firstName: "wrong",
    lastName: "",
    orgId: null,
    orgRole: null,
  };
  expect(await userForSession(claims)).toMatchObject({ firstName: "Grace", locked: true });
  remote.getUser.mockRejectedValueOnce(missing());
  expect(await userForSession({ ...claims, clerkUserId: "user_gone" })).toBeNull();
});
it("ignores only confirmed missing people and retries database and network failures", async () => {
  remote.getUser.mockRejectedValueOnce(missing()).mockRejectedValueOnce(new Error("offline"));
  const receipt = await clerkEvent(signed("user.created", { id: "user_absent" }));
  expect(receipt.status).toBe(200);
  expect(receipt.headers.get("X-Directory-Result")).toBe("absent");
  expect(await findUser("user_absent")).toBeUndefined();
  expect((await clerkEvent(signed("user.created", data("user_absent")))).status).toBe(503);
  remote.getUser.mockResolvedValueOnce(person("user_unavailable"));
  vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("failed"));
  expect(
    (await clerkEvent(signed("user.updated", data("user_unavailable", start + 500)))).status,
  ).toBe(503);
});
it("closes sessions and Git tokens atomically without reviving credentials on unban or reusing IDs on signup", async () => {
  const id = "user_owner";
  const org = "org_owner";
  const w = "ws_owner";
  const now = new Date();
  remote.getUser.mockResolvedValueOnce(person(id));
  await send("user.created", data(id));
  const owner = (await findUser(id))!;
  await db.insert(workspaces).values({
    id: w,
    clerkOrgId: org,
    name: "Test",
    slug: "owner",
    mailDomain: "example.test",
    createdAt: now,
  });
  await db.insert(repos).values({
    id: "rp_owner",
    workspaceId: w,
    name: "test",
    nameKey: "test",
    ownerType: "user",
    ownerId: owner.id,
    createdAt: now,
    updatedAt: now,
  });
  const mint = () =>
    createToken({ workspaceId: w, type: "user", id: owner.id }, "rp_owner", { scope: "read" });
  await mint();
  const bearer = sessionToken({
    sub: id,
    email: owner.email,
    iat: Math.floor((start - 100) / 1000),
  });
  const me = async (): Promise<number> => (await request("/api/me", { bearer })).status;
  expect(await me()).toBe(200);
  await send("user.updated", { ...data(id, start + 400), banned: true });
  expect(await me()).toBe(401);
  await expect(mint()).rejects.toThrow();
  await send("user.updated", data(id, start + 600));
  expect(await me()).toBe(401);
  expect((await db.select().from(repoTokens))[0]?.revokedAt).toBeTruthy();
  await mint();
  await send("user.deleted", { id }, start + 700);
  await send("user.updated", data(id, start + 800));
  expect(+(await findUser(id))!.deletedAt!).toBe(start + 700);
  expect((await db.select().from(repoTokens)).every((r) => r.revokedAt)).toBe(true);
  const newId = "user_reregister";
  remote.getUser.mockResolvedValueOnce({
    ...person(newId),
    primaryEmailAddress: person(id).primaryEmailAddress,
  });
  await send("user.created", data(newId));
  expect((await findUser(newId))!.id).not.toBe(owner.id);
  expect((await db.select().from(repos))[0]?.ownerId).toBe(owner.id);
});
it("follows org and role changes, handles removal out of order and suspends the workspace without deleting it", async () => {
  const id = "org_change";
  const org = { id, name: "Renamed", updated_at: start };
  const m = {
    id: "orgmem_one",
    role: "org:admin",
    organization: org,
    public_user_data: { user_id: "user_a" },
    updated_at: start,
  };
  await db.insert(workspaces).values({
    id: "ws_change",
    clerkOrgId: id,
    name: "Before",
    slug: "before",
    mailDomain: "example.test",
    createdAt: new Date(),
  });
  await send("organizationMembership.created", m);
  await send("organization.created", org);
  expect(await membership("user_a", id)).toBe("org:admin");
  await send("organizationMembership.updated", {
    ...m,
    updated_at: start + 110,
    role: "org:member",
  });
  await send("organizationMembership.created", m);
  expect(await membership("user_a", id)).toBe("org:member");
  await send("organizationMembership.deleted", m, start + 200);
  await send("organizationMembership.updated", { ...m, updated_at: start + 300 });
  expect(await membership("user_a", id)).toBeNull();
  await send("organization.deleted", { id });
  await send("organization.updated", { ...org, updated_at: Date.now() + 300 });
  expect(
    (await db.select().from(workspaces).where(eq(workspaces.clerkOrgId, id)))[0],
  ).toMatchObject({ status: "suspended", name: "Renamed" });
  expect((await db.select().from(clerkOrganizations))[0]?.deletedAt).toBeTruthy();
  expect((await db.select().from(clerkMemberships))[0]?.deletedAt).toBeTruthy();
});
it("closes every membership with its organization and never reopens one from a late or repeated event", async () => {
  await db.delete(clerkMemberships);
  const gone = { id: "org_gone", name: "Gone", updated_at: start };
  const kept = { id: "org_kept", name: "Kept", updated_at: start };
  const member = (id: string, user: string, organization: typeof gone, at = start) => ({
    id,
    role: "org:member",
    organization,
    public_user_data: { user_id: user },
    updated_at: at,
  });
  remote.getUser.mockResolvedValueOnce(person("user_one"));
  await send("user.created", data("user_one"));
  for (const org of [gone, kept]) await send("organization.created", org);
  for (const user of ["user_one", "user_two", "user_three"]) {
    await send("organizationMembership.created", member(`orgmem_${user}`, user, gone));
  }
  await send("organizationMembership.created", member("orgmem_kept", "user_one", kept));
  const rows = async (): Promise<Record<string, number | null>> =>
    Object.fromEntries(
      (await db.select().from(clerkMemberships)).map((r) => [r.id, r.deletedAt && +r.deletedAt]),
    );
  const before = await findUser("user_one");
  const closed = start + 500;
  await send("organization.deleted", { id: gone.id }, closed);
  const expected = {
    orgmem_user_one: closed,
    orgmem_user_two: closed,
    orgmem_user_three: closed,
    orgmem_kept: null,
  };
  expect(await rows()).toEqual(expected);
  await send("organization.deleted", { id: gone.id }, closed);
  await send("organization.deleted", { id: gone.id }, closed + 100);
  await send(
    "organizationMembership.updated",
    member("orgmem_user_one", "user_one", gone, closed + 200),
  );
  await send(
    "organizationMembership.created",
    member("orgmem_late", "user_four", gone, closed + 200),
  );
  await send(
    "organizationMembership.deleted",
    member("orgmem_user_two", "user_two", gone),
    closed + 300,
  );
  expect(await rows()).toEqual({ ...expected, orgmem_late: closed });
  expect(await membership("user_four", gone.id)).toBeNull();
  expect(await membership("user_one", kept.id)).toBe("org:member");
  expect(await findUser("user_one")).toEqual(before);
});
it("keeps the organization open when closing its memberships fails", async () => {
  const org = { id: "org_atomic", name: "Atomic", updated_at: start };
  await send("organization.created", org);
  await send("organizationMembership.created", {
    id: "orgmem_atomic",
    role: "org:member",
    organization: org,
    public_user_data: { user_id: "user_one" },
    updated_at: start,
  });
  const run = db.transaction.bind(db);
  vi.spyOn(db, "transaction").mockImplementationOnce(((fn: (tx: unknown) => Promise<unknown>) =>
    run(async (tx) => {
      const update = tx.update.bind(tx);
      vi.spyOn(tx, "update").mockImplementation(((table: never) => {
        if (table === clerkMemberships) throw new Error("failed");
        return update(table);
      }) as typeof tx.update);
      return fn(tx);
    })) as typeof db.transaction);
  expect((await clerkEvent(signed("organization.deleted", { id: org.id }))).status).toBe(503);
  expect(
    (await db.select().from(clerkOrganizations).where(eq(clerkOrganizations.id, org.id)))[0]
      ?.deletedAt,
  ).toBeNull();
  await send("organization.deleted", { id: org.id });
  expect(await membership("user_one", org.id)).toBeNull();
  expect(
    (await db.select().from(clerkMemberships).where(eq(clerkMemberships.orgId, org.id)))[0]
      ?.deletedAt,
  ).toBeTruthy();
});
it("links an unclaimed email once and never relinks a claimed user", async () => {
  const id = "user_link";
  const email = `${id}@example.test`;
  await db
    .insert(users)
    .values({ id: "us_link", email, createdAt: new Date(), updatedAt: new Date() });
  remote.getUser.mockResolvedValueOnce(person(id));
  await send("user.created", data(id));
  expect((await findUser(id))?.id).toBe("us_link");
  remote.getUser.mockResolvedValueOnce({
    ...person("user_intruder"),
    primaryEmailAddress: person(id).primaryEmailAddress,
  });
  expect((await clerkEvent(signed("user.created", data("user_intruder")))).status).toBe(503);
  expect(await findUser("user_intruder")).toBeUndefined();
  expect((await findUser(id))?.id).toBe("us_link");
});
