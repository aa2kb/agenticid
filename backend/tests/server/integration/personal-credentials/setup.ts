import { afterEach, vi } from "vitest";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("./clerk-identity")).identityClerkMock(await original()),
);
vi.mock("@/server/repos/backend", async (original) =>
  (await import("./git-backend")).gitBackendMock(await original()),
);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
