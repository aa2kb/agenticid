import type { Database } from "@/lib/api/operations";

import { drawCard } from "../output/draw-card";
import { describeUsage } from "./describe-usage";
import { writeScope } from "./write-scope";

/** Describes a database for a person. */
export function describeDatabase(database: Database): string {
  return drawCard({
    heading: database.name,
    fields: [
      ["Id", database.id],
      ["Status", database.status],
      ["Scope", writeScope(database)],
      ["Your role", database.role],
      ["Creator", database.creator.name],
      ["Storage", database.storage],
      ["Usage", describeUsage(database.usage)],
    ],
    text: database.description,
  });
}
