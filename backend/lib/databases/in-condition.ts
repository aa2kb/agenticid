import { ident } from "./ident";
import type { Cell, Condition } from "./store";

/** Matches the rows whose column holds one of the values. */
export const inCondition = (column: string, values: readonly Cell[]): Condition => ({
  sql: `${ident(column)} IN (${values.map(() => "?").join(", ")})`,
  params: [...values],
});
