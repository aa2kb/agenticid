import { afterEach, expect, it, vi } from "vitest";

import { testEnv } from "../../tests/support/clerk";
import { uniqueName } from "../../tests/support/unique-name";
import { directoryReady } from "./directory-ready";
import { directoryWrite } from "./directory-write";
import { markSync } from "./mark-sync";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const useInstance = (id: string): object => Object.assign(testEnv, { CLERK_INSTANCE_ID: id });

afterEach(() => useInstance(""));

it.each([
  ["receivedAt", "reconciledAt"],
  ["reconciledAt", "receivedAt"],
] as const)("is not ready with %s alone, only with %s too", async (first, second) => {
  const instance = uniqueName("ins_");
  useInstance(instance);
  await expect(directoryReady()).resolves.toBe(false);
  await directoryWrite((tx) => markSync(tx, instance, first));
  await expect(directoryReady()).resolves.toBe(false);
  await directoryWrite((tx) => markSync(tx, instance, second));
  await expect(directoryReady()).resolves.toBe(true);
  useInstance(uniqueName("ins_"));
  await expect(directoryReady()).resolves.toBe(false);
});

it("is never ready without a Clerk instance", async () => {
  await expect(directoryReady()).resolves.toBe(false);
});
