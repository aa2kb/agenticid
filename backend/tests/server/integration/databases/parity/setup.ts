import { beforeEach, vi } from "vitest";

import { memoryD1 } from "../../../../support/memory-d1";
import { installDatabases } from "../../../../support/stores";

vi.mock("void/db", async () => (await import("../../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () =>
  (await import("../../../../support/storage")).voidStorageMock(),
);
vi.mock("void/env", async () => (await import("../../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", async () => ({
  memberClerkIds: (await import("../../../../support/members")).memberClerkIds,
}));

beforeEach(() => {
  installDatabases(memoryD1());
});
