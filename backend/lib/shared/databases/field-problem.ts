/** Why a name, a setting or a value is refused. */
export type FieldProblem = { ok: false; message: string };

/** A refusal with its message, which the caller completes with the key it is about. */
export const fieldProblem = (message: string): FieldProblem => ({ ok: false, message });
