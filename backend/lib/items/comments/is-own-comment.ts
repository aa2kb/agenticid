import type { ItemContext } from "../context";
import type { StoredComment } from "./item-comment";

/** Whether the asker wrote the comment. */
export const isOwnComment = ({ me }: ItemContext, { author }: StoredComment): boolean =>
  author.type === me.type && author.id === me.id;
