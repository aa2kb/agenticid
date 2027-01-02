import type { Settings } from "../field-def";
import type { FieldProblem } from "../field-problem";

/** The settings of one field type, as they arrive and as they are kept. */
export type RawSettings = Readonly<Record<string, unknown>>;
export type SettingsCheck = { ok: true; settings: Settings } | FieldProblem;
