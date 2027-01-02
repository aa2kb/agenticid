import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";
import { SAMPLE_HOME } from "@/lib/demo/sample-home";

export type Props = InferProps<typeof loader>;

/** Agentframe app preview (issue 140): the Home screen with sample data. Not linked from the app. */
export const loader = defineHandler(() => ({ console: PREVIEW_CONSOLE, home: SAMPLE_HOME }));
