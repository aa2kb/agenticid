import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentPage } from "@/server/console/agent-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  agentPage(
    signedInUser(c),
    { orgId: c.get("orgId"), orgRole: c.get("orgRole") },
    c.req.param("slug") ?? "",
  ),
);
