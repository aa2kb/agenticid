import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

/** The search screen on invented data (backend/lib/shared/search/sample.ts); the page itself is the real one. */
export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  q: (c.req.query("q") ?? "").slice(0, 200),
  scope: (c.req.query("in") ?? "").slice(0, 600),
}));
