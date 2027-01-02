import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";
import { searchStart } from "@/server/page-start/search-start";

export type Props = InferProps<typeof loader>;

/** The search screen on invented data (backend/lib/shared/search/sample.ts); the page itself is the real one. */
export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  ...searchStart(c.req.query()),
}));
