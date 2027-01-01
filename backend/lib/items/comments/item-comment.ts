import type { ResolvedItem } from "../item";

type Author = { type: "agent" | "member"; id: string };

export type ItemComment = {
  id: string;
  ref: string;
  /** The top-level comment this replies to; null for a top-level comment. */
  parentId: string | null;
  author: Author & { name: string };
  /** Empty once removed. */
  body: string;
  createdAt: string;
  editedAt: string | null;
  removed: boolean;
  can: { edit: boolean; remove: boolean };
};

export type CommentPage = {
  item: Pick<ResolvedItem, "ref" | "title" | "url">;
  comments: ItemComment[];
  next: string | null;
  total: number;
  access: ResolvedItem["access"];
};

/** A comment as it is stored, whichever of the two places holds it. */
export type StoredComment = {
  id: string;
  parentId: string | null;
  author: Author;
  body: string;
  createdAt: number;
  editedAt: number | null;
  removed: boolean;
  /** `row`: it lives in the own timeline of the row's database. */
  storedIn: "item_comments" | "row";
};
