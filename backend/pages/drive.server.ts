import { defineHandler } from "void";
import type { InferProps } from "void";

import { drivePage } from "@/server/console/drive-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  drivePage(signedInUser(c), c.get("orgId"), { agent: c.req.query("agent") }),
);
