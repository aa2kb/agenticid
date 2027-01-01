import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

/** The item page on invented data (backend/lib/shared/items/sample.ts); the page itself is the real one. */
export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  agent: "operations",
  itemRef: c.req.param("ref") ?? "",
}));
