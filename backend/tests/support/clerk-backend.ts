/**
 * @clerk/backend with the Clerk API replaced: sessions are still verified for real (test key pair), while
 * organizations and memberships live in memory. Use it with:
 * vi.mock("@clerk/backend", async (original) => (await import("./clerk-backend")).clerkBackendMock(await original()));
 */
import { vi } from "vitest";

type NewOrg = { name: string; createdBy: string };

export const orgs = new Map<string, { name: string; members: string[] }>();
let count = 0;

export const clerkApi = {
  createOrganization: vi.fn(async ({ name, createdBy }: NewOrg) => {
    const id = `org_test_${++count}`;
    orgs.set(id, { name, members: [createdBy] });
    return { id };
  }),
  deleteOrganization: vi.fn(async (id: string) => {
    orgs.delete(id);
  }),
  getOrganizationMembershipList: vi.fn(async ({ userId }: { userId: string }) => ({
    data: [...orgs]
      .filter(([, org]) => org.members.includes(userId))
      .map(([id]) => ({ organization: { id } })),
  })),
};

export function clerkBackendMock(actual: typeof import("@clerk/backend")) {
  return {
    ...actual,
    createClerkClient: (options: Parameters<typeof actual.createClerkClient>[0]) => {
      const real = actual.createClerkClient(options);
      return {
        authenticateRequest: real.authenticateRequest.bind(real),
        organizations: {
          createOrganization: clerkApi.createOrganization,
          deleteOrganization: clerkApi.deleteOrganization,
        },
        users: { getOrganizationMembershipList: clerkApi.getOrganizationMembershipList },
      };
    },
  };
}
