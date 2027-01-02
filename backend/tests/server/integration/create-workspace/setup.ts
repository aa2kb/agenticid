import { beforeEach, vi } from "vitest";

import { testEnv } from "../../../support/clerk";
import { clerkDouble } from "./clerk-double";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) => {
  const { clerkBackendMock } = await import("../../../support/clerk-backend");
  const double = await import("./clerk-double");
  return clerkBackendMock(await original(), double.clerkDouble);
});

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  clerkDouble.createOrganization.mockClear();
  clerkDouble.deleteOrganization.mockClear();
});
