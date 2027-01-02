import { attachments, auditLog, messages } from "@schema";
import { beforeAll, beforeEach, vi } from "vitest";
import { db } from "void/db";
import { storage } from "void/storage";

import type * as cutover from "@/server/cutover";

import { storedKeys } from "../../../support/stored-files";
import { seedMailbox } from "./seed-mail";

vi.mock("@/server/cutover", async (original) => {
  const { switchState } = await import("./switch-state");
  return { ...(await original<typeof cutover>()), readOnly: () => switchState.on };
});
vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());

beforeAll(async () => {
  await seedMailbox("sampletenant");
  await seedMailbox("other");
});

beforeEach(async () => {
  await db.delete(attachments);
  await db.delete(messages);
  await db.delete(auditLog);
  await storage.delete(await storedKeys());
});
