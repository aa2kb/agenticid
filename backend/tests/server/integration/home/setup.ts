import { agents, attachments, auditLog } from "@schema";
import { beforeAll, vi } from "vitest";
import { db } from "void/db";

import { daysAgo, seedMail, seedTeam } from "./seed-home";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

/** Mail on both sides of every boundary that Home counts by; returns the newest message of alpha. */
async function seedMessages(): Promise<string> {
  const first = await seedMail("alpha", "bo", { at: daysAgo(0, 3_600_000), bytes: 1000 });
  await seedMail("alpha", "bo", { at: daysAgo(6) }); // first moment of this week
  await seedMail("alpha", "ada", { at: daysAgo(6, -1) }); // last moment of the week before
  await seedMail("alpha", "ada", { at: daysAgo(13) }); // first moment on the chart
  await seedMail("alpha", "cy", { at: daysAgo(13, -1) }); // too old for the chart
  for (const name of ["dee", "eve", "fin"]) await seedMail("alpha", name, { at: daysAgo(20) });
  await seedMail("alpha", "ada", { at: daysAgo(29, -1) }); // too old for "busiest"
  await seedMail("beta", "ada", { at: daysAgo(0), bytes: 5000 });
  return first;
}

/** Seven entries of alpha, a day apart, and one of beta. */
async function seedActivity(): Promise<void> {
  const entry = { actorType: "system", action: "agent.created", targetType: "agent" } as const;
  await db.insert(auditLog).values([
    ...Array.from({ length: 7 }, (_, index) => ({
      ...entry,
      id: `au_${index}`,
      workspaceId: "ws_alpha",
      targetId: `t${index}`,
      createdAt: daysAgo(7 - index),
    })),
    { ...entry, id: "au_beta", workspaceId: "ws_beta", targetId: "beta", createdAt: daysAgo(0) },
  ]);
}

beforeAll(async () => {
  await seedTeam("alpha", ["ada", "bo", "cy", "dee", "eve", "fin"]);
  await seedTeam("beta", ["ada"]);
  await db.insert(agents).values({
    id: "ag_gone",
    workspaceId: "ws_alpha",
    slug: "gone",
    displayName: "Gone",
    status: "deactivated",
    createdAt: daysAgo(60),
  });
  await db.insert(attachments).values({
    id: "att_1",
    workspaceId: "ws_alpha",
    messageId: await seedMessages(),
    filename: "a.pdf",
    contentType: "application/pdf",
    sizeBytes: 50,
    r2Key: "att/1",
  });
  await seedActivity();
});
