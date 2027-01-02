import "./setup";
import { repos, repoTokens, users } from "@schema";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "void/db";

import { clerkEvent } from "@/server/clerk-events";
import { findUser } from "@/server/directory/find-user";
import { createToken } from "@/server/repos/create-token";
import { userForSession } from "@/server/users";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { clerkMissing } from "./clerk-missing";
import { clerkPerson } from "./clerk-person";
import { remote } from "./clerk-remote";
import { personEvent } from "./person-event";
import { seedClerkWorkspace } from "./seed-clerk-workspace";
import { acceptSignedEvents, deliverEvent, signedEvent } from "./signed-event";

const start = Date.now() - 20_000;

beforeEach(acceptSignedEvents);
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** Stores the repository "test" that a person owns. */
async function seedRepo(repo: { id: string; workspaceId: string; ownerId: string }): Promise<void> {
  const now = new Date();
  await db.insert(repos).values({
    ...repo,
    name: "test",
    nameKey: "test",
    ownerType: "user",
    createdAt: now,
    updatedAt: now,
  });
}

it("uses live details for an unknown id, handles repeats and never applies a stale session or event", async () => {
  const id = "user_a";
  remote.getUser.mockResolvedValueOnce(clerkPerson(id, start));
  const req = signedEvent("user.created", { ...personEvent(id, start), first_name: "wrong" });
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
  await deliverEvent("user.updated", {
    ...personEvent(id, start + 100),
    first_name: "Grace",
    locked: true,
  });
  await deliverEvent("user.updated", personEvent(id, start + 20));
  const claims = {
    clerkUserId: id,
    email: "old@example.test",
    firstName: "wrong",
    lastName: "",
    orgId: null,
    orgRole: null,
  };
  expect(await userForSession(claims)).toMatchObject({ firstName: "Grace", locked: true });
  remote.getUser.mockRejectedValueOnce(clerkMissing());
  expect(await userForSession({ ...claims, clerkUserId: "user_gone" })).toBeNull();
});

it("closes sessions and Git tokens atomically without reviving credentials on unban or reusing IDs on signup", async () => {
  const id = "user_owner";
  const org = "org_owner";
  const workspaceId = "ws_owner";
  const repo = "rp_owner";
  remote.getUser.mockResolvedValueOnce(clerkPerson(id, start));
  await deliverEvent("user.created", personEvent(id, start));
  const owner = (await findUser(id))!;
  await seedClerkWorkspace({ id: workspaceId, clerkOrgId: org, name: "Test", slug: "owner" });
  await seedRepo({ id: repo, workspaceId, ownerId: owner.id });
  const mint = (): Promise<{ secret: string }> =>
    createToken({ workspaceId, type: "user", id: owner.id }, repo, { scope: "read" });
  await mint();
  const bearer = sessionToken({
    sub: id,
    email: owner.email,
    iat: Math.floor((start - 100) / 1000),
  });
  const me = async (): Promise<number> => (await request("/api/me", { bearer })).status;
  expect(await me()).toBe(200);
  await deliverEvent("user.updated", { ...personEvent(id, start + 400), banned: true });
  expect(await me()).toBe(401);
  await expect(mint()).rejects.toThrow();
  await deliverEvent("user.updated", personEvent(id, start + 600));
  expect(await me()).toBe(401);
  expect((await db.select().from(repoTokens))[0]?.revokedAt).toBeInstanceOf(Date);
  await mint();
  await deliverEvent("user.deleted", { id }, start + 700);
  await deliverEvent("user.updated", personEvent(id, start + 800));
  expect((await findUser(id))!.deletedAt?.getTime()).toBe(start + 700);
  expect((await db.select().from(repoTokens)).every((row) => row.revokedAt instanceof Date)).toBe(
    true,
  );
  const newId = "user_reregister";
  remote.getUser.mockResolvedValueOnce({
    ...clerkPerson(newId, start),
    primaryEmailAddress: clerkPerson(id, start).primaryEmailAddress,
  });
  await deliverEvent("user.created", personEvent(newId, start));
  expect((await findUser(newId))!.id).not.toBe(owner.id);
  expect((await db.select().from(repos))[0]?.ownerId).toBe(owner.id);
});

it("links an unclaimed email once and never relinks a claimed user", async () => {
  const id = "user_link";
  const email = `${id}@example.test`;
  await db
    .insert(users)
    .values({ id: "us_link", email, createdAt: new Date(), updatedAt: new Date() });
  remote.getUser.mockResolvedValueOnce(clerkPerson(id, start));
  await deliverEvent("user.created", personEvent(id, start));
  expect((await findUser(id))?.id).toBe("us_link");
  remote.getUser.mockResolvedValueOnce({
    ...clerkPerson("user_intruder", start),
    primaryEmailAddress: clerkPerson(id, start).primaryEmailAddress,
  });
  expect(
    (await clerkEvent(signedEvent("user.created", personEvent("user_intruder", start)))).status,
  ).toBe(503);
  expect(await findUser("user_intruder")).toBeUndefined();
  expect((await findUser(id))?.id).toBe("us_link");
});
