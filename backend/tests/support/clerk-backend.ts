/**
 * @clerk/backend with the Clerk API replaced: sessions are still verified for real (test key pair), while
 * organizations and memberships live in memory, one set per test file. Use it with:
 * vi.mock("@clerk/backend", async (original) => (await import("./clerk-backend")).clerkBackendMock(await original()));
 */
import type * as clerkSdk from "@clerk/backend";
import { vi } from "vitest";
import type { Mock } from "vitest";

import { uniqueName } from "./unique-name";

type NewOrg = { name: string; createdBy: string };
type Memberships = { data: { organization: { id: string } }[] };
type ClerkApi = {
  createOrganization: Mock<(org: NewOrg) => Promise<{ id: string }>>;
  deleteOrganization: Mock<(id: string) => Promise<void>>;
  getOrganizationMembershipList: Mock<(person: { userId: string }) => Promise<Memberships>>;
};

/** Clerk's organization calls over a map, as spies. */
export function clerkApi(): ClerkApi {
  const orgs = new Map<string, string[]>();
  return {
    createOrganization: vi.fn(async ({ createdBy }: NewOrg) => {
      const id = uniqueName("org_test_");
      orgs.set(id, [createdBy]);
      return { id };
    }),
    deleteOrganization: vi.fn(async (id: string) => {
      orgs.delete(id);
    }),
    getOrganizationMembershipList: vi.fn(async ({ userId }: { userId: string }) => ({
      data: [...orgs]
        .filter(([, members]) => members.includes(userId))
        .map(([id]) => ({ organization: { id } })),
    })),
  };
}

type ClerkDouble = {
  authenticateRequest: clerkSdk.ClerkClient["authenticateRequest"];
  organizations: Pick<ClerkApi, "createOrganization" | "deleteOrganization">;
  users: Pick<ClerkApi, "getOrganizationMembershipList">;
};
type ClerkSdkDouble = Omit<typeof clerkSdk, "createClerkClient"> & {
  createClerkClient: (options: clerkSdk.ClerkOptions) => ClerkDouble;
};

/** The SDK with every client's organizations and memberships served by `api`. */
export function clerkBackendMock(actual: typeof clerkSdk, api = clerkApi()): ClerkSdkDouble {
  return {
    ...actual,
    createClerkClient: (options) => {
      const real = actual.createClerkClient(options);
      return {
        authenticateRequest: real.authenticateRequest.bind(real),
        organizations: {
          createOrganization: api.createOrganization,
          deleteOrganization: api.deleteOrganization,
        },
        users: { getOrganizationMembershipList: api.getOrganizationMembershipList },
      };
    },
  };
}
