import { apiKeys, messages } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

import { openOutbox } from "../../../support/mail-test";
import { deliverLast } from "./deliver-last";
import { fixtures } from "./mail-fixture";
import { results } from "./mail-output";
import { call } from "./mail-request";

const withOutbox = base.extend("outbox", { auto: true }, openOutbox);
const withPeers = withOutbox.extend("alpha", { scope: "file" }, fixtures.alpha);
const it = withPeers.extend("beta", { scope: "file", auto: true }, fixtures.beta);

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
// isolation and keys
it("shows an agent only its own mail", async ({ alpha, beta }) => {
  const mine = results.detail.parse(
    (
      await call("POST", "/v1/me/messages", {
        key: alpha.ada.key,
        body: { to: ["x@example.com"], subject: "Mine", text: "private" },
      })
    ).data,
  ).message;
  for (const other of [alpha.bob, beta.eve]) {
    expect((await call("GET", `/v1/me/messages/${mine.id}`, { key: other.key })).status).toBe(404);
    expect(
      (
        await call("PATCH", `/v1/me/messages/${mine.id}`, {
          key: other.key,
          body: { read: true },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await call("POST", `/v1/me/messages/${mine.id}/reply`, {
          key: other.key,
          body: { text: "hi" },
        })
      ).status,
    ).toBe(404);
    expect((await call("GET", `/v1/me/threads/${mine.threadId}`, { key: other.key })).status).toBe(
      404,
    );
    expect(
      JSON.stringify((await call("GET", "/v1/me/messages", { key: other.key })).data),
    ).not.toContain("Mine");
  }
});

it("needs a valid key", async () => {
  for (const path of ["/v1/me/messages", "/v1/me/threads"]) {
    expect((await call("GET", path)).status).toBe(401);
  }
  expect(
    (
      await call("POST", "/v1/me/messages", {
        key: "ia_live_wrong",
        body: { to: ["a@example.com"], subject: "s", text: "t" },
      })
    ).status,
  ).toBe(401);
});

it("still accepts keys that start with ia_test_", async ({ alpha }) => {
  const legacy = `ia_test_${newKeySecret().slice("ia_live_".length)}`;
  await db.insert(apiKeys).values({
    id: "key_legacy",
    workspaceId: "ws_alpha",
    agentId: alpha.bob.id,
    hash: await hashKey(legacy),
    prefix: shownPrefix(legacy),
    scopes: "mail:self",
    createdAt: new Date(),
  });
  expect((await call("GET", "/v1/me/messages", { key: legacy })).status).toBe(200);
});

it("counts sent mail in the console's numbers, with received mail", async ({ alpha, outbox }) => {
  const sent = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: [alpha.bob.address], subject: "Counted", text: "Count both copies" },
  });
  expect(sent.status).toBe(201);
  await deliverLast(outbox, alpha.bob.address);

  const { homeStats } = await import("@/server/home");
  const all = await db.select().from(messages).where(eq(messages.workspaceId, "ws_alpha"));
  expect(all.some((message) => message.direction === "out")).toBe(true);
  expect(all.some((message) => message.direction === "in")).toBe(true);
  expect((await homeStats("ws_alpha")).messageCount).toBe(all.length);
});
