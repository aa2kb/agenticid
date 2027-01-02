import { agents, mailboxes } from "@schema";
import type { CloudContext } from "void";
import { and, asc, eq, sql } from "void/db";

import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

import { creationFor, liveConsole, mailDeliveryOn } from "./console";
import { NO_STATS } from "./home";
import { searchText } from "./inbox/search-text";
import { ADMIN_ROLE } from "./session-claims";
import { workspaceForOrg } from "./workspaces";

// Only choose an acting agent for screens that actually need one. The directory loads separately.
async function actingAgent(id: string, slug?: string) {
  const [row] = await db
    .select({
      avatar: avatarColumn,
      slug: agents.slug,
      name: agents.displayName,
      address: sql<string>`case when ${mailboxes.status} = 'active' then ${mailboxes.address} else '' end`,
    })
    .from(agents)
    .innerJoin(
      mailboxes,
      and(eq(mailboxes.workspaceId, agents.workspaceId), eq(mailboxes.agentId, agents.id)),
    )
    .where(eq(agents.workspaceId, id))
    .orderBy(
      sql`case when ${agents.slug} = ${slug ?? ""} then 0 else 1 end`,
      asc(agents.displayName),
      asc(mailboxes.createdAt),
      asc(agents.id),
    )
    .limit(1);
  return row;
}

export async function consoleShell(c: CloudContext, path: string) {
  const user = c.get("currentUser");
  if (
    !user ||
    !/^\/(?:agents(?:\/[^/]+)?|inbox|settings|keys|org-chart|webhooks|search|drive|calendar|tasks|databases|items\/.+|repositories(?:\/[^/]+)?)?$/.test(
      path,
    )
  ) {
    return null;
  }
  const workspace = await workspaceForOrg(c.get("orgId"));
  const role = c.get("orgRole");
  const admin = role === ADMIN_ROLE;
  const q = c.req.query();
  const who =
    workspace && /^\/(?:drive|calendar|tasks|databases|items)(?:\/|$)/.test(path)
      ? await actingAgent(workspace.id, q.agent)
      : null;
  const console = {
    ...(await liveConsole(user, workspace, who ? [who] : [])),
    progressive: Boolean(workspace),
  };
  const base = { console, agent: who?.slug ?? null };
  switch (path) {
    case "/": {
      return {
        console,
        home: {
          ...NO_STATS,
          agentCount: 0,
          deliveryOn: mailDeliveryOn(),
          creation: creationFor(workspace, role),
        },
      };
    }
    case "/agents": {
      return {
        console,
        agents: [],
        creation: creationFor(workspace, role),
        initial: { team: q.team || null, view: q.view === "list" ? "list" : "cards", q: q.q ?? "" },
      };
    }
    case "/org-chart": {
      return { console, agents: [] };
    }
    case "/settings": {
      return {
        console,
        settings: { members: null, apiKeys: null, domain: null, audit: [] },
        openOn: q.panel,
      };
    }
    case "/inbox": {
      return {
        console,
        message: q.message,
        inbox: {
          q: searchText(q.q),
          agentFilter: q.agent || null,
          agents: [],
          messages: [],
          selected: null,
          next: null,
          deliveryOn: mailDeliveryOn(),
        },
      };
    }
    case "/keys": {
      return { console, access: admin && workspace ? { people: [], keys: [] } : null };
    }
    case "/tasks":
    case "/calendar": {
      return {
        ...base,
        canWrite: admin,
        deadlines: q.tasks === "1",
        list: q.list ?? null,
        task: q.task ?? null,
      };
    }
    case "/drive": {
      return base;
    }
    case "/databases": {
      return { ...base, database: q.database ?? null, table: q.table ?? null, row: q.row ?? null };
    }
    case "/search": {
      return { console, q: (q.q ?? "").slice(0, 200), scope: (q.in ?? "").slice(0, 600) };
    }
    default: {
      if (path.startsWith("/agents/")) {
        return {
          console,
          slug: c.req.param("slug"),
          agent: null,
          reports: [],
          keys: admin ? [] : null,
        };
      }
      if (path.startsWith("/items/")) return { ...base, itemRef: c.req.param("ref") ?? "" };
      if (path.startsWith("/repositories/")) return { console, repo: c.req.param("id") };
      return { console };
    }
  }
}
