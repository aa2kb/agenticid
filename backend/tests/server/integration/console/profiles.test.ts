import "./setup";
import { agents, mailboxes } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { page, pages } from "./page";
import { created } from "./seed";

it("counts, charts and records only the session workspace", async () => {
  const { home } = await page("/", "alpha", pages.home);
  expect(home).toMatchObject({
    agentCount: 1,
    activeAgents: 1,
    messageCount: 1,
    storedBytes: 15,
    deliveryOn: false,
  });
  expect(home.activity).toMatchObject([{ id: "au_alpha" }]);
  expect(JSON.stringify(home)).not.toContain("beta");
  expect(
    (await page("/org-chart", "alpha", pages.agents)).agents.map((entry) => entry.slug),
  ).toEqual(["bot-alpha"]);
  const { settings } = await page("/settings", "alpha", pages.settings);
  expect(settings.domain).toEqual({
    name: "mail.agenticid.cloud",
    addressPattern: "<agent>.alpha@mail.agenticid.cloud",
  });
  expect(settings.audit).toMatchObject([
    { id: "au_alpha", actor: "system", target: "message “Secret alpha”" },
  ]);
  expect(settings).toMatchObject({ members: null, apiKeys: null });
  expect(JSON.stringify(settings)).not.toContain("beta");
});

it("shows a profile only for an agent of the session workspace", async () => {
  expect((await page("/agents/bot-alpha", "alpha", pages.profile)).agent).toMatchObject({
    name: "Bot alpha",
  });
  const other = await page("/agents/bot-beta", "alpha", pages.profile);
  expect(other.agent).toBeNull();
  expect(JSON.stringify(other)).not.toContain("Bot beta");
});

it("links a manager and its reports, and refuses a manager from another workspace", async () => {
  const createdAt = created();
  await db.insert(agents).values({
    id: "ag_report",
    workspaceId: "ws_alpha",
    slug: "report",
    displayName: "Report",
    managerId: "ag_alpha",
    createdAt,
  });
  await db.insert(mailboxes).values({
    id: "mb_report",
    workspaceId: "ws_alpha",
    agentId: "ag_report",
    address: "report.alpha@mail.agenticid.cloud",
    createdAt,
  });
  const profile = await page("/agents/bot-alpha", "alpha", pages.reports);
  expect(profile.reports).toMatchObject([
    { slug: "report", manager: { slug: "bot-alpha", name: "Bot alpha" } },
  ]);
  for (const managerId of ["ag_beta", "ag_report", "ag_missing"]) {
    await expect(
      db.update(agents).set({ managerId }).where(eq(agents.id, "ag_report")),
    ).rejects.toThrow();
  }
  await expect(
    db.insert(agents).values({
      id: "ag_cross",
      workspaceId: "ws_beta",
      slug: "cross",
      displayName: "Cross",
      managerId: "ag_alpha",
      createdAt,
    }),
  ).rejects.toThrow();
});
