import { CURSOR_FLAG } from "../flags/page-flags";
import type { Flag } from "../types";

/** The flags of a long list in a database: how many, and where to go on. */
export const DATABASE_PAGE_FLAGS: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 50, at most 200)" },
  CURSOR_FLAG,
];
