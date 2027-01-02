import { defineHandler } from "void";
import type { InferProps } from "void";

import { databasePage } from "@/server/console/database-page";
import { requirePageUser, signedInUser } from "@/server/guards";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) =>
  databasePage(signedInUser(c), c.get("orgId"), {
    agent: c.req.query("agent"),
    database: c.req.query("database"),
    table: c.req.query("table"),
    row: c.req.query("row"),
  }),
);
