import type { Flag } from "../types";

/** `--cursor`, for the next page of a list. */
export const CURSOR_FLAG: Flag = {
  name: "cursor",
  type: "string",
  description: "The `next` value of the previous page",
};

/** `--limit` and `--cursor`, for a list that comes in pages of 25. */
export const PAGE_FLAGS: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 25)" },
  CURSOR_FLAG,
];
