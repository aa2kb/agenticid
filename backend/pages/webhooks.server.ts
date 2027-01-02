import { defineHandler } from "void";
import type { InferProps } from "void";

import { webhooksPage } from "@/server/console/webhooks-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  webhooksPage(signedInUser(c), c.get("orgId")),
);
