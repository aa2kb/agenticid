import { defineHandler } from "void";
import type { InferProps } from "void";

import { webhooksPage } from "@/server/console/webhooks-page";
import { requirePageUser, signedInUser } from "@/server/guards";
import { searchStart } from "@/server/page-start/search-start";

export type Props = InferProps<typeof loader>;

/** Workspace search . The query and scope live in the address (`?q=&in=`), so Back from a result keeps both; the results load from /api/search, where access is checked. */
export const loader = defineHandler(requirePageUser, async (c) => ({
  ...(await webhooksPage(signedInUser(c), c.get("orgId"))),
  ...searchStart(c.req.query()),
}));
