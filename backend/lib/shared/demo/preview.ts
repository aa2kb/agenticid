import type { Console } from "@/lib/console/types";

import { SAMPLE_CONSOLE } from "./data";

/** The sample console under the Agentframe app preview (issue 140): the same data, with its links kept inside the preview. */
export const PREVIEW_CONSOLE: Console = { ...SAMPLE_CONSOLE, basePath: "/preview/agentframe-app" };
