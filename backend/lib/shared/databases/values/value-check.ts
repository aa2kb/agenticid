import type { Rules, Stored } from "../field-def";
import type { FieldProblem } from "../field-problem";

/** One value after the check: the form that is stored, or why it is refused. */
export type ValueCheck = { ok: true; stored: Stored } | FieldProblem;
/** Checks a value that is not null against the rules of its field. */
export type ValueParser = (value: unknown, rules: Rules) => ValueCheck;
