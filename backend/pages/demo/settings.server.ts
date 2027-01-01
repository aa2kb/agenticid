import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_CONSOLE, SAMPLE_SETTINGS } from "@/lib/demo/data";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: SAMPLE_CONSOLE,
  settings: SAMPLE_SETTINGS,
  openOn: c.req.query("panel"),
}));
