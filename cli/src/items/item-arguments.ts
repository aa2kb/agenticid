import type { Flag, Positional } from "../types";

/** The item a command works on. */
export const REF_ARGUMENT: Positional = {
  name: "ref",
  description:
    "An item reference (task/tk_…, row/<database>/<table>/<row>, file/…) or its permanent link",
  required: true,
};

/** `--ref`, for a comment that is kept inside a database. */
export const REF_FLAG: Flag = {
  name: "ref",
  type: "string",
  description:
    "Only for a row comment kept in the database's own timeline (cm_…): the row's reference",
};

/** `--limit` and `--cursor`, for a page of comments. */
export const COMMENT_PAGE_FLAGS: Flag[] = [
  { name: "limit", type: "number", description: "Comments per page (default 50, at most 100)" },
  { name: "cursor", type: "string", description: "`next` from the previous page" },
];
