import { defineHandler } from "void";
import type { InferProps } from "void";

import { webhooksPage } from "@/server/console";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

/** Workspace search . The query and scope live in the address (`?q=&in=`), so Back from a result keeps both; the results load from /api/search, where access is checked. */
export const loader = defineHandler(requirePageUser, async (c) => ({
  ...(await webhooksPage(signedInUser(c), c.get("orgId"))),
  q: (c.req.query("q") ?? "").slice(0, 200),
  scope: (c.req.query("in") ?? "").slice(0, 600),
}));
