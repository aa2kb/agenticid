import { agents, attachments, mailboxes, messages } from "@schema";
import type { CloudContext } from "void";
import { and, asc, count, eq, sql, sum } from "void/db";
import { z } from "zod";

import { dayOf } from "@/lib/console/stats";
import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

import { listAudit } from "./audit";
import { apiError } from "./errors";
import { ACTIVITY_LIMIT, agentCounts, busiestAgents, messagesPerDay } from "./home";
import { readMessage } from "./inbox/read-message";
import { inventory } from "./keys/inventory";
import { ADMIN_ROLE } from "./session-claims";
import { workspaceForOrg } from "./workspaces";

const input = z.object({
  part: z.enum([
    "directory",
    "org",
    "agent",
    "reports",
    "people",
    "keys",
    "counts",
    "days",
    "total",
    "storage",
    "busiest",
    "activity",
    "domain",
    "audit",
    "message",
  ]),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  slug: z.string().min(1).max(200).optional(),
  message: z.string().min(1).max(200).optional(),
});

// Page by agent, not mailbox. Manager names and counts are only needed in the reporting views.
function directory(id: string, offset: number, part: string, slug?: string) {
  const address = sql<string>`(select m.address from ${mailboxes} m where m.workspace_id = "agents"."workspace_id"
    and m.agent_id = "agents"."id" and m.status = 'active' order by m.created_at, m.id limit 1)`;
  const detail = part === "org" || part === "agent" || part === "reports";
  const manager = sql`select a.id from ${agents} a where a.workspace_id = ${id} and a.slug = ${slug ?? ""}`;
  return db
    .select({
      avatar: avatarColumn,
      slug: agents.slug,
      name: agents.displayName,
      address,
      status: agents.status,
      ...(detail
        ? {
            title: agents.title,
            team: agents.team,
            manager:
              sql`(select json_build_object('slug', a.slug, 'name', a.display_name)::text from ${agents} a
        where a.workspace_id = "agents"."workspace_id" and a.id = "agents"."manager_id")`.mapWith(
                (v: string) => JSON.parse(v),
              ),
            messageCount: sql<number>`(select count(*)::integer from ${messages} m where m.workspace_id = "agents"."workspace_id" and m.agent_id = "agents"."id")`,
          }
        : {}),
    })
    .from(agents)
    .where(
      and(
        eq(agents.workspaceId, id),
        sql`${address} is not null`,
        part === "agent"
          ? eq(agents.slug, slug!)
          : part === "reports"
            ? sql`"agents"."manager_id" = (${manager})`
            : undefined,
      ),
    )
    .orderBy(asc(agents.displayName), asc(agents.id))
    .limit(25)
    .offset(offset);
}

/** Each projection rechecks the session. A stale tab cannot combine two organizations. */
export async function consolePart(c: CloudContext, name: string) {
  if (!c.get("currentUser")) return c.json(apiError("unauthorized", "Sign in required"), 401);
  const parsed = input.safeParse({ ...c.req.query(), part: name });
  const invalid = () => c.json(apiError("invalid_input", "Invalid section or parameters"), 400);
  if (!parsed.success) return invalid();
  const { part, slug, message, offset } = parsed.data;
  const expected = c.req.header("x-console-org");
  const forbidden = () => c.json(apiError("forbidden", "Section unavailable"), 403);
  if (expected && expected !== c.get("orgId")) return forbidden();
  if ((part === "people" || part === "keys") && c.get("orgRole") !== ADMIN_ROLE) return forbidden();
  const workspace = await workspaceForOrg(c.get("orgId"));
  if (!workspace) return forbidden();
  const id = workspace.id;
  const today = dayOf(Date.now());
  switch (part) {
    case "counts": {
      return c.json(await agentCounts(id, true));
    }
    case "days": {
      return c.json(await messagesPerDay(id, today));
    }
    case "total": {
      const [row] = await db
        .select({ total: count() })
        .from(messages)
        .where(eq(messages.workspaceId, id));
      return c.json(row?.total ?? 0);
    }
    case "storage": {
      const [[mail], [files]] = await Promise.all([
        db
          .select({ bytes: sum(messages.sizeBytes) })
          .from(messages)
          .where(eq(messages.workspaceId, id)),
        db
          .select({ bytes: sum(attachments.sizeBytes) })
          .from(attachments)
          .where(eq(attachments.workspaceId, id)),
      ]);
      return c.json(Number(mail?.bytes ?? 0) + Number(files?.bytes ?? 0));
    }
    case "busiest": {
      return c.json(await busiestAgents(id, today));
    }
    case "activity": {
      return c.json(await listAudit(id, ACTIVITY_LIMIT));
    }
    case "audit": {
      return c.json(await listAudit(id, 25, offset));
    }
    case "domain": {
      return c.json({
        name: workspace.mailDomain,
        addressPattern: `<agent>.${workspace.slug}@${workspace.mailDomain}`,
      });
    }
    case "people": {
      return c.json(
        await db
          .select({
            id: agents.id,
            slug: agents.slug,
            name: agents.displayName,
            status: agents.status,
            role: agents.role,
            avatar: avatarColumn,
          })
          .from(agents)
          .where(eq(agents.workspaceId, id))
          .orderBy(asc(agents.slug))
          .limit(25)
          .offset(offset),
      );
    }
    case "keys": {
      if (!slug) return c.json(await inventory(id, undefined, offset));
      const [agent] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(and(eq(agents.workspaceId, id), eq(agents.slug, slug)))
        .limit(1);
      return c.json(agent ? await inventory(id, agent.id, offset) : []);
    }
    case "message": {
      return message ? c.json(await readMessage(id, message)) : invalid();
    }
    default: {
      if ((part === "agent" || part === "reports") && !slug) return invalid();
      return c.json(await directory(id, offset, part, slug));
    }
  }
}
