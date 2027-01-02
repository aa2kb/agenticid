import { defineHandler } from "void";
import type { InferProps } from "void";

import { drivePage } from "@/server/console/drive-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

/** The full page of a workspace item . The item and its discussion load from /api/items, where access is checked. */
export const loader = defineHandler(requirePageUser, async (c) => {
  const base = await drivePage(signedInUser(c), c.get("orgId"), { agent: c.req.query("agent") });
  return { ...base, itemRef: c.req.param("ref") ?? "" };
});
