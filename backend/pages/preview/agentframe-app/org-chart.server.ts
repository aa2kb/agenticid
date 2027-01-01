import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_AGENTS } from "@/lib/demo/data";
import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(() => ({ console: PREVIEW_CONSOLE, agents: SAMPLE_AGENTS }));
