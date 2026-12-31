import { ClerkAPIResponseError } from "@clerk/backend/errors";
import { clerkDirectory, users } from "@schema";
import { db } from "void/db";
import { vi, it, expect } from "vitest";
import { directoryReady, directoryWrite, markSync, findUser, membership } from "@/server/directory";
import { dailyDirectory, reconcile } from "@/server/clerk-reconcile";
import { memberClerkIds, organizationIdsOf } from "@/server/clerk-orgs";
import { request } from "../support/app";
import { testEnv, sessionToken } from "../support/clerk";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
const remote = vi.hoisted(() => ({getUser:vi.fn(), getUserList:vi.fn(), getOrganizationList:vi.fn(), getOrganizationMembershipList:vi.fn()}));
vi.mock("@clerk/backend", async original => {
  const real = (await import("../support/clerk-backend")).clerkBackendMock(await original());
  return { ...real, createClerkClient: (args: Parameters<typeof real.createClerkClient>[0]) => ({
    ...real.createClerkClient(args), users:remote, organizations:remote,
  }) };
});

it("activates database permissions only after delivery and a full snapshot, and confirms absences",async()=>{
  const instance="ins_test", orgId="org_catchup";
  Object.assign(testEnv,{CLERK_INSTANCE_ID:instance, CLERK_WEBHOOK_SIGNING_SECRET:crypto.randomUUID()});
  const pair=["user_first","user_second"].map(id=>({id,firstName:"Test",banned:false,locked:false,updatedAt:Date.now()-1000,
    primaryEmailAddress:{emailAddress:id+"@example.test",verification:{status:"verified"}}}));
  const group={id:orgId,name:"Test",updatedAt:Date.now()-1000};
  const entry={id:"orgmem_test",organization:group,publicUserData:{userId:pair[0].id},role:"org:member",updatedAt:group.updatedAt};
  remote.getUserList.mockResolvedValue({data:pair,totalCount:3});
  remote.getOrganizationList.mockResolvedValue({data:[group],totalCount:1});
  remote.getOrganizationMembershipList.mockResolvedValue({data:[entry],totalCount:1});
  await expect(reconcile(instance)).rejects.toThrow("Incomplete");
  expect(await db.select().from(users)).toHaveLength(0);
  remote.getUserList.mockResolvedValue({data:pair,totalCount:2});
  await dailyDirectory();
  await dailyDirectory();
  expect(remote.getUserList).toHaveBeenCalledTimes(2);
  expect(await directoryReady()).toBe(false);
  await directoryWrite(tx=>markSync(tx,instance,"receivedAt"));
  expect(await directoryReady()).toBe(true);
  remote.getOrganizationMembershipList.mockClear();
  const bearer=sessionToken({sub:"user_first",email:pair[0].primaryEmailAddress.emailAddress,o:{id:orgId,rol:"admin"}});
  expect(await membership("user_first",orgId)).toBe("org:member");
  expect((await request("/api/me",{bearer})).status).toBe(200);
  expect(await memberClerkIds(orgId)).toEqual(["user_first"]);
  expect(await organizationIdsOf("user_first")).toEqual([orgId]);
  expect(remote.getOrganizationMembershipList).not.toHaveBeenCalled();
  expect(remote.getUser).not.toHaveBeenCalled();
  remote.getUserList.mockResolvedValue({data:[],totalCount:0});
  remote.getUser.mockRejectedValueOnce(new Error("timeout"));
  await expect(reconcile(instance)).rejects.toThrow("timeout");
  remote.getUser.mockRejectedValue(new ClerkAPIResponseError("missing",{status:404,data:[{code:"resource_not_found",message:"missing"}]}));
  await expect(reconcile(instance)).rejects.toThrow("Unusual");
  expect((await findUser("user_first"))!.deletedAt).toBeNull();
  remote.getUserList.mockResolvedValue({data:[pair[0]],totalCount:1});
  remote.getOrganizationMembershipList.mockResolvedValue({data:[],totalCount:0});
  await reconcile(instance);
  expect((await findUser("user_second"))!.deletedAt).toBeTruthy();
  expect((await request("/api/me",{bearer})).status).toBe(403);
  expect(await db.select().from(clerkDirectory)).toHaveLength(1);
});
