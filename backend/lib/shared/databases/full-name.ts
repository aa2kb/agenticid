import { SUFFIX } from "./field-types";
import type { FieldType } from "./field-types";

/** The full key of a field: `contact_email__email` from `contact_email` and `email`. */
export const fullName = (name: string, type: FieldType): string => `${name}__${SUFFIX[type]}`;
