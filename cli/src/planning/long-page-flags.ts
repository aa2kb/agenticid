import { CURSOR_FLAG } from "../flags/page-flags";
import type { Flag } from "../types";

/** `--limit` and `--cursor`, for a list that comes in pages of 100. */
export const LONG_PAGE_FLAGS: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 100)" },
  CURSOR_FLAG,
];
