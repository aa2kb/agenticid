import { atomic } from "@/server/transaction";

import type { MemberSession } from "../agents/create-console-agent";
import { consoleAgent } from "./console-agent";
import { roleChange } from "./role-change";
import type { KeyTarget } from "./role-change";

/** A workspace admin gives an agent the Agent or Admin role from the console. */
export async function setConsoleRole(
  session: MemberSession,
  slug: string,
  role: KeyTarget["role"],
): Promise<{ role: KeyTarget["role"] }> {
  const { author, agent } = await consoleAgent(session, slug);
  if (agent.role !== role) await atomic(roleChange(author, agent, { role, at: new Date() }));
  return { role };
}
