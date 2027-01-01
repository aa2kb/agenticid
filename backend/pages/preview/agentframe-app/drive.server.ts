import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

/** The Drive screen on invented data (backend/lib/shared/drive/sample.ts); the page itself is the real one. */
export const loader = defineHandler(() => ({ console: PREVIEW_CONSOLE, agent: "billing" }));
