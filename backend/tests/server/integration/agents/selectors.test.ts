import { agents, messages } from "@schema";
import { it, expect, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request } from "../../../support/app";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const driveList = z.object({ drives: z.array(z.unknown()) });
const identity = z.object({ agent: z.object({ id: z.string() }) });
const resolved = z.object({ item: z.object({ access: z.record(z.string(), z.unknown()) }) });
const toolReply = z.object({
  result: z.discriminatedUnion("isError", [
    z.object({ isError: z.literal(true), structuredContent: z.never().optional() }),
    z.object({ isError: z.literal(false), structuredContent: z.unknown() }),
  ]),
});

async function listMessages(
  ann: Person,
  bob: Person,
): Promise<z.infer<typeof toolReply>["result"]> {
  return toolReply.parse(
    (
      await api(ann, "POST", "/mcp", {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_messages", arguments: { agent: bob.id } },
      })
    ).data,
  ).result;
}

async function seedMail(bob: Person): Promise<string> {
  const [owner] = await db.select().from(agents).where(eq(agents.id, bob.id));
  if (!owner) throw new Error("Expected the mailbox owner");
  const message = `msg_test_${bob.id}`;
  await db.insert(messages).values({
    id: message,
    workspaceId: owner.workspaceId,
    agentId: bob.id,
    mailboxId: `mb_${bob.id}`,
    envelopeFrom: "test@example.com",
    envelopeTo: "test@example.com",
    fromAddress: "test@example.com",
    subject: "Test private mail",
    sizeBytes: 1,
    rawKey: "test",
    direction: "in",
    threadId: message,
    receivedAt: new Date(),
  });
  return message;
}

async function checkSelectors(
  { ann, bob }: { ann: Person; bob: Person },
  role: "admin" | "agent",
  drives: unknown,
): Promise<void> {
  for (const [path, command] of [
    ["/v1/drives", "drive"],
    ["/v1/me/messages", "mail"],
    ["/v1/databases", "databases"],
    ["/v1/repos", "repos"],
  ] as const) {
    const rest = await api(ann, "GET", `${path}?agent=${bob.id}`);
    const terminal = await cli(ann, command, "list", "--agent", bob.slug);
    if (role === "admin") {
      expect(rest.status, path).toBe(200);
      expect(terminal.data, command).toEqual(rest.data);
      if (command === "drive") expect(rest.data).toEqual(drives);
    } else {
      expect(rest.status).toBe(403);
      expect(terminal.code).toBe("forbidden");
    }
  }
}

async function checkInbox(ann: Person, bob: Person, message: string): Promise<void> {
  expect(JSON.stringify((await cli(ann, "mail", "list", "--agent", bob.slug)).data)).toContain(
    message,
  );
  expect(JSON.stringify((await cli(ann, "mail", "list")).data)).not.toContain(message);
  const ref = `/v1/items/resolve?ref=inbox/${bob.id}`;
  expect(
    resolved.parse((await api(ann, "GET", `${ref}&agent=${bob.id}`)).data).item.access,
  ).toEqual({
    read: true,
    comment: false,
  });
  expect((await api(ann, "GET", ref)).status).toBe(404);
  expect(
    (
      await api(ann, "PATCH", `/v1/me/messages/${message}?agent=${bob.id}`, {
        read: true,
      })
    ).status,
  ).toBe(400);
  expect((await api(ann, "PATCH", `/v1/me/messages/${message}`, { read: true })).status).toBe(404);
}

it("reads the selected agent, keeps the caller, rejects write selectors and stops at demotion", async () => {
  const { boss, ann, bob } = await seedWorld();
  const message = await seedMail(bob);
  const drives = await cli(bob, "drive", "list");
  expect(driveList.parse(drives.data).drives.length).toBeGreaterThan(0);
  for (const role of ["admin", "agent"] as const) {
    expect((await api(boss, "PATCH", `/v1/agents/${ann.id}`, { role })).status).toBe(200);
    await checkSelectors({ ann, bob }, role, drives.data);
    const result = await listMessages(ann, bob);
    expect(result.isError).toBe(role !== "admin");
    if (role === "admin") {
      expect(JSON.stringify(result.structuredContent)).toContain(message);
      await checkInbox(ann, bob, message);
    }
    expect(
      (await api(ann, "POST", `/v1/drives?agent=${bob.id}`, { name: "Test denied" })).status,
    ).toBe(400);
    expect(identity.parse((await api(ann, "GET", "/v1/me")).data).agent.id).toBe(ann.id);
  }
  const wrong = await request(`/v1/agents/${boss.id}/keys`, {
    method: "POST",
    bearer: boss.key,
    body: "not JSON",
    headers: { "content-type": "text/plain" },
  });
  expect(wrong.status).toBe(415);
  expect((await api(boss, "GET", "/v1/me")).status).toBe(200);
});
