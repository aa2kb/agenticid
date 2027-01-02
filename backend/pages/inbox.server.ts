import { defineHandler } from "void";
import type { InferProps } from "void";

import { inboxPage } from "@/server/console/inbox-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  inboxPage(signedInUser(c), c.get("orgId"), {
    agent: c.req.query("agent"),
    message: c.req.query("message"),
    q: c.req.query("q"),
  }),
);
