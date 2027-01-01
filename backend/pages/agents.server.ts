import { defineHandler } from "void";
import type { InferProps } from "void";

import { agentListPage } from "@/server/console";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => {
  const page = await agentListPage(signedInUser(c), c.get("orgId"), c.get("orgRole"));
  // Where the screen opens: the team, the view and the member search from the address.
  const { team, view, q } = c.req.query();
  return {
    ...page,
    initial: {
      team: team || null,
      view: view === "list" ? ("list" as const) : ("cards" as const),
      q: q ?? "",
    },
  };
});
