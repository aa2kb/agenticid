import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(() => ({ console: PREVIEW_CONSOLE }));
