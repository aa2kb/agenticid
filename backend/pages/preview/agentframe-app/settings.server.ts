import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_SETTINGS } from "@/lib/demo/data";
import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  settings: SAMPLE_SETTINGS,
  openOn: c.req.query("panel"),
}));
