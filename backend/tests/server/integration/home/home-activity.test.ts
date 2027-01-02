/** Home's numbers: real counts by UTC day, and only ever the workspace's own rows. */
import "./setup";
import { auditLog, messages } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { homeStats } from "@/server/home";

import { daysAgo, NOW, seedMail, seedTeam } from "./seed-home";

describe("homeStats", () => {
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
    await seedTeam("mixed", ["ada", "bo"]);
    await seedMail("mixed", "ada", { at: daysAgo(0, 1000) });
    const sent = await seedMail("mixed", "ada", { at: daysAgo(0, 2000) });
    await seedMail("mixed", "bo", { at: daysAgo(1) });
    await db.update(messages).set({ direction: "out" }).where(eq(messages.id, sent));
    const stats = await homeStats("ws_mixed", NOW);
    expect(stats.messageCount).toBe(3);
    expect(stats.days.at(-1)).toBe(2);
    expect(stats.busiest).toEqual([
      { slug: "ada", name: "ADA", count: 2 },
      { slug: "bo", name: "BO", count: 1 },
    ]);
  });
});
