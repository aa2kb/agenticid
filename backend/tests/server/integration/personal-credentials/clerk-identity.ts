import type * as clerkSdk from "@clerk/backend";
import { vi } from "vitest";
import type { Mock } from "vitest";

import { clerkBackendMock } from "../../../support/clerk-backend";

type IdentityCall = Mock<(...args: unknown[]) => Promise<unknown>>;

/** What Clerk answers about a person: their account and their organizations. */
export const identity: { account: IdentityCall; memberships: IdentityCall } = {
  account: vi.fn(),
  memberships: vi.fn(),
};

type IdentityClient = {
  users: { getUser: IdentityCall; getOrganizationMembershipList: IdentityCall };
};
type IdentitySdk = Omit<typeof clerkSdk, "createClerkClient"> & {
  createClerkClient: (options: clerkSdk.ClerkOptions) => IdentityClient;
};

/** The Clerk SDK with real session checks and every person read from `identity`. */
export function identityClerkMock(actual: typeof clerkSdk): IdentitySdk {
  const sdk = clerkBackendMock(actual);
  return {
    ...sdk,
    createClerkClient: (options) => ({
      ...sdk.createClerkClient(options),
      users: { getUser: identity.account, getOrganizationMembershipList: identity.memberships },
    }),
  };
}
