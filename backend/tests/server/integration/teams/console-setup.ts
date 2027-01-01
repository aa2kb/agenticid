import { beforeEach, vi } from "vitest";

import { testEnv } from "../../../support/clerk";
import { installMemoryDrive } from "../../../support/stores";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  installMemoryDrive();
});
