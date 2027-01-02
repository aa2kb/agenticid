import type * as clerkSdk from "@clerk/backend";
import { vi } from "vitest";
import type { Mock } from "vitest";

import { clerkBackendMock } from "../../../support/clerk-backend";

type RemoteCall = Mock<(...args: unknown[]) => Promise<unknown>>;
type Remote = {
  getUser: RemoteCall;
  getUserList: RemoteCall;
  getOrganizationList: RemoteCall;
  getOrganizationMembershipList: RemoteCall;
};

/** Clerk's own copy of the directory: each test says what these reads answer. */
export const remote: Remote = {
  getUser: vi.fn(),
  getUserList: vi.fn(),
  getOrganizationList: vi.fn(),
  getOrganizationMembershipList: vi.fn(),
};

type RemoteClient = { users: Remote; organizations: Remote };
type RemoteSdk = Omit<typeof clerkSdk, "createClerkClient"> & {
  createClerkClient: (options: clerkSdk.ClerkOptions) => RemoteClient;
};

/** The Clerk SDK with real session checks and every directory read answered by `remote`. */
export function remoteClerkMock(actual: typeof clerkSdk): RemoteSdk {
  const sdk = clerkBackendMock(actual);
  return {
    ...sdk,
    createClerkClient: (options) => ({
      ...sdk.createClerkClient(options),
      users: remote,
      organizations: remote,
    }),
  };
}
