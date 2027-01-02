import { defineHandler } from "void";
import type { InferProps } from "void";

import { planningPage } from "@/server/console/planning-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  planningPage(
    signedInUser(c),
    { orgId: c.get("orgId"), orgRole: c.get("orgRole") },
    {
      agent: c.req.query("agent"),
      tasks: c.req.query("tasks"),
      list: c.req.query("list"),
      task: c.req.query("task"),
    },
  ),
);
