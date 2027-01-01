import { z } from "@hono/zod-openapi";

import type { IndexSpec } from "./types";

const named = { instance: z.string(), workspaceId: z.string() };
const storedSpec = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("drive"), ...named, bucket: z.string() }),
  z.object({ kind: z.literal("records"), ...named, query: z.string() }),
  z.object({
    kind: z.literal("table"),
    ...named,
    d1: z.string(),
    query: z.string(),
    table: z.string(),
    columns: z.array(z.string()),
  }),
]);

/** What an index reads, from the text its registry row keeps. Throws when the text is not a whole definition. */
export function readIndexSpec(text: string): IndexSpec {
  const stored: unknown = JSON.parse(text);
  return storedSpec.parse(stored);
}
