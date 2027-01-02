import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentsStart } from "@/lib/page-start/agents-start";
import { agentListPage } from "@/server/console/agent-list-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => {
  const page = await agentListPage(signedInUser(c), c.get("orgId"), c.get("orgRole"));
  return {
    ...page,
    initial: agentsStart(c.req.query()),
  };
});
