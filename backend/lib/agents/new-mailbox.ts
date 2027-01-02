import { workspaces } from "@schema";
import { sql } from "void/db";
import type { SQL } from "void/db";

import { newId } from "../ids";
import { configuredRoutes } from "../mail/configured-routes";

type Home = { workspaceId: string; workspaceSlug: string; mailDomain: string };
type NewMailbox = { id: string; address: SQL<string> };

/** Resolves the workspace's current suffix inside the insert, serialized with any concurrent rename. */
const addressIn = ({ workspaceId }: Home, slug: string, unchanged = sql``): SQL<string> =>
  sql<string>`(SELECT ${slug} || '.' || slug || '@' || mail_domain FROM ${workspaces} WHERE id = ${workspaceId} ${unchanged})`;

/** The mailbox of a new agent. Where mail is routed per address, its route is made first and the insert fails when the workspace was renamed meanwhile. */
export async function newMailbox(home: Home, slug: string): Promise<NewMailbox> {
  const id = newId("mb");
  const routes = configuredRoutes();
  if (!routes) return { id, address: addressIn(home, slug) };
  const { workspaceSlug, mailDomain } = home;
  const listed = await routes.list();
  await routes.ensure({ id, address: `${slug}.${workspaceSlug}@${mailDomain}` }, listed);
  const unchanged = sql`AND slug = ${workspaceSlug} AND mail_domain = ${mailDomain}`;
  return { id, address: addressIn(home, slug, unchanged) };
}
