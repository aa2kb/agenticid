import { agents } from "@schema";
import { db, eq } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";

/** What the console sends with every change. */
export const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

/** An agent the server accepts. */
export const BOT = { firstName: " Billing ", lastName: "Bot", slug: "billing-bot" };

/** Sends the console's "Add agent" form. */
export async function addAgent(
  cookie: string | undefined,
  input: unknown,
  headers: Record<string, string> = JSON_HEADERS,
): Promise<Response> {
  return request("/api/agents", { cookie, method: "POST", body: JSON.stringify(input), headers });
}

const agentsPageData = z.looseObject({
  creation: z.looseObject({ allowed: z.boolean() }),
  agents: z.array(z.unknown()),
});

/** What the Agents page shows for one session. */
export async function agentsPage(cookie: string): Promise<z.output<typeof agentsPageData>> {
  const response = await request("/agents", { cookie, document: true });
  return agentsPageData.parse(await response.json());
}

/** The agents stored for one workspace. */
export function agentsOf(workspaceId: string): Promise<(typeof agents.$inferSelect)[]> {
  return db.select().from(agents).where(eq(agents.workspaceId, workspaceId));
}
