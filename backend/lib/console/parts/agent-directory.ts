import { agents, mailboxes, messages } from "@schema";
import type { SQL } from "drizzle-orm";
import type { SelectedFields } from "drizzle-orm/pg-core";
import { and, asc, eq, sql } from "void/db";

import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

import { PART_PAGE_SIZE } from "./part-input";

const address = sql<string>`(select m.address from ${mailboxes} m where m.workspace_id = "agents"."workspace_id"
    and m.agent_id = "agents"."id" and m.status = 'active' order by m.created_at, m.id limit 1)`;

const LISTED = {
  avatar: avatarColumn,
  slug: agents.slug,
  name: agents.displayName,
  address,
  status: agents.status,
};

const REPORTING = {
  ...LISTED,
  title: agents.title,
  team: agents.team,
  manager:
    sql`(select json_build_object('slug', a.slug, 'name', a.display_name)::text from ${agents} a
        where a.workspace_id = "agents"."workspace_id" and a.id = "agents"."manager_id")`.mapWith(
      (value: string): unknown => JSON.parse(value),
    ),
  messageCount: sql<number>`(select count(*)::integer from ${messages} m where m.workspace_id = "agents"."workspace_id" and m.agent_id = "agents"."id")`,
};

type Page = { workspaceId: string; offset: number };

/** Page by agent, not mailbox. */
const readPage = async (
  fields: SelectedFields,
  { workspaceId, offset }: Page,
  only?: SQL,
): Promise<unknown[]> =>
  db
    .select(fields)
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), sql`${address} is not null`, only))
    .orderBy(asc(agents.displayName), asc(agents.id))
    .limit(PART_PAGE_SIZE)
    .offset(offset);

const managedBy = (workspaceId: string, slug: string): SQL =>
  sql`"agents"."manager_id" = (select a.id from ${agents} a where a.workspace_id = ${workspaceId} and a.slug = ${slug})`;

/** The agents of a workspace in pages. Manager names and counts are only read for the reporting views. */
export const agentDirectory = {
  list: async (page: Page): Promise<unknown[]> => readPage(LISTED, page),
  org: async (page: Page): Promise<unknown[]> => readPage(REPORTING, page),
  agent: async (page: Page, slug: string): Promise<unknown[]> =>
    readPage(REPORTING, page, eq(agents.slug, slug)),
  reports: async (page: Page, slug: string): Promise<unknown[]> =>
    readPage(REPORTING, page, managedBy(page.workspaceId, slug)),
};
