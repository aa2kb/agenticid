import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

/** The Calendar screen on invented data (backend/lib/shared/planning/sample.ts); the page itself is the real one. */
export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  agent: "billing",
  canWrite: true,
  deadlines: c.req.query("tasks") === "1",
  list: c.req.query("list") ?? null,
  task: c.req.query("task") ?? null,
}));
