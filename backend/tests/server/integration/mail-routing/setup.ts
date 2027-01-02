import { afterEach, vi } from "vitest";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", () => ({
  env: { MAIL_ROUTING_ZONE_ID: "1".repeat(32), MAIL_ROUTING_TOKEN: "fixture" },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
