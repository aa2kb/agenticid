import { beforeAll, vi } from "vitest";

import { seed } from "./seed";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
beforeAll(async () => {
  await seed("alpha");
  await seed("beta");
});
