import type { z } from "zod";

import type { flagSchema } from "./schema-parts";

/** Whether a yes-or-no value of a query string says yes. */
export const isFlagOn = (flag: z.infer<typeof flagSchema> | undefined): boolean =>
  flag === "true" || flag === "1";
