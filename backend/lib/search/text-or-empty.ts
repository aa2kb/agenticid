/** The text of a text column, or nothing when the column is empty. */
export const textOrEmpty = (value: unknown): string => (typeof value === "string" ? value : "");
