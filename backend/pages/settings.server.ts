import { defineHandler } from "void";
import type { InferProps } from "void";

import { settingsPage } from "@/server/console/settings-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => ({
  ...(await settingsPage(signedInUser(c), c.get("orgId"))),
  openOn: c.req.query("panel"),
}));
