import "./setup";
import { apiKeys, auditLog, users } from "@schema";
import { expect, it } from "vitest";
import { db } from "void/db";

import { page, pages } from "./page";
import { created, seed } from "./seed";

async function seedActors(): Promise<void> {
  const createdAt = created();
  await seed("named");
  await db.insert(users).values({
    id: "us_named",
    clerkUserId: "user_named",
    email: "gina@example.com",
    firstName: "Gina",
    lastName: "Gamma",
    createdAt,
    updatedAt: createdAt,
  });
  await db.insert(apiKeys).values({
    id: "key_named",
    workspaceId: "ws_named",
    agentId: "ag_named",
    hash: "hash-named",
    prefix: "aid_ab12",
    scopes: "mail:read",
    createdAt,
  });
}

type AuditEvent = typeof auditLog.$inferInsert;
function row(
  sequence: number,
  actor: Pick<AuditEvent, "actorType" | "actorId">,
  target: Pick<AuditEvent, "action" | "targetType" | "targetId">,
): AuditEvent {
  return {
    id: `au_named_${sequence}`,
    workspaceId: "ws_named",
    ...actor,
    ...target,
    createdAt: new Date(created().getTime() + sequence * 60_000),
  };
}
it("shows people, agents, keys and teams by name, and falls back to the id for what is gone", async () => {
  await seedActors();
  await db
    .insert(auditLog)
    .values([
      row(
        1,
        { actorType: "member", actorId: "us_named" },
        { action: "agent.created", targetType: "agent", targetId: "ag_named" },
      ),
      row(
        2,
        { actorType: "member", actorId: "us_named" },
        { action: "api_key.issued", targetType: "api_key", targetId: "key_named" },
      ),
      row(
        3,
        { actorType: "agent", actorId: "ag_named" },
        { action: "workspace.created", targetType: "workspace", targetId: "ws_named" },
      ),
      row(
        4,
        { actorType: "member", actorId: "us_gone" },
        { action: "agent.created", targetType: "agent", targetId: "ag_gone" },
      ),
    ]);
  const { settings } = await page("/settings", "named", pages.settings);
  const byId = new Map(settings.audit.map((entry) => [entry.id, entry]));
  expect(byId.get("au_named_1")).toMatchObject({ actor: "Gina Gamma", target: "agent Bot named" });
  expect(byId.get("au_named_2")).toMatchObject({
    actor: "Gina Gamma",
    target: "key aid_ab12… (Bot named)",
  });
  expect(byId.get("au_named_3")).toMatchObject({
    actor: "agent Bot named",
    target: "team Name named",
  });
  expect(byId.get("au_named_4")).toMatchObject({ actor: "a team member", target: "agent ag_gone" });
});
