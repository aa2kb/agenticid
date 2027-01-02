import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentsPage } from "@/server/console/agents-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  agentsPage(signedInUser(c), c.get("orgId")),
);
