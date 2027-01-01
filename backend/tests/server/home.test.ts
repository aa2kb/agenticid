/** Home's numbers: real counts by UTC day, and only ever the workspace's own rows. */
import { agents, attachments, auditLog, mailboxes, messages, workspaces } from "@schema";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { DAY_MS } from "@/lib/console/stats";
import { homeStats, NO_STATS } from "@/server/home";

import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());

const NOW = Date.parse("2026-12-20T15:00:00Z");
const MIDNIGHT = Date.parse("2026-12-20T00:00:00Z");
const daysAgo = (days: number, ms = 0): Date => new Date(MIDNIGHT - days * DAY_MS + ms);
const createdAt = daysAgo(60);

async function team(slug: string, names: string[]): Promise<string> {
  const workspaceId = `ws_${slug}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: slug,
    clerkOrgId: `org_${slug}`,
    mailDomain: "mail.agenticid.cloud",
    createdAt,
  });
  for (const name of names) {
    await db.insert(agents).values({
      id: `ag_${slug}_${name}`,
      workspaceId,
      slug: name,
      displayName: name.toUpperCase(),
      createdAt,
    });
    await db.insert(mailboxes).values({
      id: `mb_${slug}_${name}`,
      workspaceId,
      agentId: `ag_${slug}_${name}`,
      address: `${name}.${slug}@mail.agenticid.cloud`,
      createdAt,
    });
  }
  return workspaceId;
}

async function mail(
  slug: string,
  name: string,
  receivedAt: Date,
  sizeBytes = 100,
): Promise<string> {
  const id = uniqueName("msg_");
  await db.insert(messages).values({
    id,
    workspaceId: `ws_${slug}`,
    agentId: `ag_${slug}_${name}`,
    mailboxId: `mb_${slug}_${name}`,
    envelopeFrom: "a@example.com",
    envelopeTo: `${name}.${slug}@mail.agenticid.cloud`,
    fromAddress: "a@example.com",
    subject: "x",
    sizeBytes,
    rawKey: `raw/${id}`,
    receivedAt,
  });
  return id;
}

const names = ["ada", "bo", "cy", "dee", "eve", "fin"];

beforeAll(async () => {
  await team("alpha", names);
  await team("beta", ["ada"]);
  await db.insert(agents).values({
    id: "ag_gone",
    workspaceId: "ws_alpha",
    slug: "gone",
    displayName: "Gone",
    status: "deactivated",
    createdAt,
  });

  const first = await mail("alpha", "bo", daysAgo(0, 3_600_000), 1000);
  await mail("alpha", "bo", daysAgo(6)); // first moment of this week
  await mail("alpha", "ada", daysAgo(6, -1)); // last moment of the week before
  await mail("alpha", "ada", daysAgo(13)); // first moment on the chart
  await mail("alpha", "cy", daysAgo(13, -1)); // too old for the chart
  for (const name of ["dee", "eve", "fin"]) await mail("alpha", name, daysAgo(20));
  await mail("alpha", "ada", daysAgo(29, -1)); // too old for "busiest"
  await mail("beta", "ada", daysAgo(0), 5000);
  await db.insert(attachments).values({
    id: "att_1",
    workspaceId: "ws_alpha",
    messageId: first,
    filename: "a.pdf",
    contentType: "application/pdf",
    sizeBytes: 50,
    r2Key: "att/1",
  });

  for (let i = 0; i < 7; i++) {
    await db.insert(auditLog).values({
      id: `au_${i}`,
      workspaceId: "ws_alpha",
      actorType: "system",
      action: "agent.created",
      targetType: "agent",
      targetId: `t${i}`,
      createdAt: daysAgo(7 - i),
    });
  }
  await db.insert(auditLog).values({
    id: "au_beta",
    workspaceId: "ws_beta",
    actorType: "system",
    action: "agent.created",
    targetType: "agent",
    targetId: "beta",
    createdAt: daysAgo(0),
  });
});

describe("homeStats", () => {
  it("counts agents, messages and bytes of one workspace", async () => {
    const stats = await homeStats("ws_alpha", NOW);
    expect(stats).toMatchObject({
      activeAgents: 6,
      deactivatedAgents: 1,
      messageCount: 9,
      storedBytes: 1000 + 8 * 100 + 50,
    });
  });

  it("puts each message on its UTC day, 14 days ending today", async () => {
    const { days } = await homeStats("ws_alpha", NOW);
    expect(days).toEqual([1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1]);
  });

  it("names the five busiest agents of the last 30 days, ties by address", async () => {
    const { busiest } = await homeStats("ws_alpha", NOW);
    expect(busiest).toEqual([
      { slug: "ada", name: "ADA", count: 2 },
      { slug: "bo", name: "BO", count: 2 },
      { slug: "cy", name: "CY", count: 1 },
      { slug: "dee", name: "DEE", count: 1 },
      { slug: "eve", name: "EVE", count: 1 },
    ]);
  });

  it("lists the eight latest audit entries, never another workspace's", async () => {
    await db.insert(auditLog).values({
      id: "au_extra",
      workspaceId: "ws_alpha",
      actorType: "system",
      action: "agent.created",
      targetType: "agent",
      targetId: "extra",
      createdAt: daysAgo(30),
    });
    const { activity } = await homeStats("ws_alpha", NOW);
    expect(activity.map((a) => a.id)).toEqual([
      "au_6",
      "au_5",
      "au_4",
      "au_3",
      "au_2",
      "au_1",
      "au_0",
      "au_extra",
    ]);
    await db.delete(auditLog).where(eq(auditLog.id, "au_extra"));
    expect(await homeStats("ws_beta", NOW)).toMatchObject({
      activeAgents: 1,
      messageCount: 1,
      storedBytes: 5000,
      activity: [{ id: "au_beta" }],
    });
  });

  it("counts sent mail with received mail, per day, in the total and per agent", async () => {
    await team("mixed", ["ada", "bo"]);
    await mail("mixed", "ada", daysAgo(0, 1000));
    const sent = await mail("mixed", "ada", daysAgo(0, 2000));
    await mail("mixed", "bo", daysAgo(1));
    await db.update(messages).set({ direction: "out" }).where(eq(messages.id, sent));
    const stats = await homeStats("ws_mixed", NOW);
    expect(stats.messageCount).toBe(3);
    expect(stats.days.at(-1)).toBe(2);
    expect(stats.busiest).toEqual([
      { slug: "ada", name: "ADA", count: 2 },
      { slug: "bo", name: "BO", count: 1 },
    ]);
  });

  it("is all zeros for a workspace with nothing", async () => {
    await team("empty", []);
    expect(await homeStats("ws_empty", NOW)).toEqual(NO_STATS);
  });
});

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
