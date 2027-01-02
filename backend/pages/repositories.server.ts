import { defineHandler } from "void";
import type { InferProps } from "void";

import { repositoriesPage } from "@/server/console/repositories-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  repositoriesPage(signedInUser(c), c.get("orgId")),
);
