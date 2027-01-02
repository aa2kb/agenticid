import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentListPage } from "@/server/console/agent-list-page";
import { requirePageUser, signedInUser } from "@/server/guards";
import { agentsStart } from "@/server/page-start/agents-start";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => {
  const page = await agentListPage(signedInUser(c), c.get("orgId"), c.get("orgRole"));
  return {
    ...page,
    initial: agentsStart(c.req.query()),
  };
});
