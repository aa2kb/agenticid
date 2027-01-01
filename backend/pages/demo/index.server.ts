import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_CONSOLE, SAMPLE_HOME } from "@/lib/demo/data";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(() => ({ console: SAMPLE_CONSOLE, home: SAMPLE_HOME }));
