import type { Operation } from "./operation";
import { READ_OPERATIONS } from "./read-operations";
import { ROW_OPERATIONS } from "./row-operations";
import { SHARING_OPERATIONS } from "./sharing-operations";
import { STRUCTURE_OPERATIONS } from "./structure-operations";

/** Every operation on a database with the lowest role that may use it. */
export const OPERATIONS: readonly Operation[] = [
  ...READ_OPERATIONS,
  ...ROW_OPERATIONS,
  ...STRUCTURE_OPERATIONS,
  ...SHARING_OPERATIONS,
];
