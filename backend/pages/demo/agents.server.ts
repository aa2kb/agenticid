import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_AGENTS, SAMPLE_CONSOLE } from "@/lib/demo/data";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(() => ({ console: SAMPLE_CONSOLE, agents: SAMPLE_AGENTS }));
