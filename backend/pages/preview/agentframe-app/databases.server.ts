import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

/** The Databases screen on invented data (backend/lib/shared/databases/sample.ts); the page itself is the real one. */
export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  agent: "operations",
  database: c.req.query("database") ?? null,
  table: c.req.query("table") ?? null,
  row: c.req.query("row") ?? null,
}));
