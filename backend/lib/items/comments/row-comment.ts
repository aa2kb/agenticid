import type { ApiComment } from "../../databases/find-comment";
import type { StoredComment } from "./item-comment";

type Kept = Pick<ApiComment, "id" | "author" | "body" | "createdAt" | "editedAt">;

/** A comment that already lives in the own timeline of a row's database. Only agents write there. */
export const rowComment = ({ id, author, body, createdAt, editedAt }: Kept): StoredComment => ({
  id,
  parentId: null,
  author: { type: "agent", id: author },
  body,
  createdAt,
  editedAt,
  removed: false,
  storedIn: "row",
});
