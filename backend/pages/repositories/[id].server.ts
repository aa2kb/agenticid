import { defineHandler } from "void";
import type { InferProps } from "void";

import { repositoriesPage } from "@/server/console";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => ({
  ...(await repositoriesPage(signedInUser(c), c.get("orgId"))),
  repo: c.req.param("id") ?? "",
}));
