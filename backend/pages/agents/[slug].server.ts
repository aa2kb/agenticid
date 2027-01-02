import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentPage } from "@/server/console";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  agentPage(signedInUser(c), c.get("orgId"), c.get("orgRole"), c.req.param("slug") ?? ""),
);
