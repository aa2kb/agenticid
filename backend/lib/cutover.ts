import { env } from "void/env";

/** Operator switch. Normal operation requires no setting. */
export const readOnly = (): boolean => env.CUTOVER_READ_ONLY === "on";
