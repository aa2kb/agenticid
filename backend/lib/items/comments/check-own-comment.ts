import { notFound } from "../../api/not-found";
import { ApiProblemError } from "../../api/problem";
import type { ItemContext } from "../context";
import type { ResolvedItem } from "../item";
import { checkMayComment } from "./check-may-comment";
import { isOwnComment } from "./is-own-comment";
import type { StoredComment } from "./item-comment";

type Change = { item: ResolvedItem; comment: StoredComment; change: "edit" | "remove" };

/** Only its author changes a comment, while it still exists and they may still comment on its item. */
export function checkOwnComment(ctx: ItemContext, { item, comment, change }: Change): void {
  if (comment.removed) throw notFound();
  checkMayComment(item);
  if (isOwnComment(ctx, comment)) return;
  throw new ApiProblemError(403, "forbidden", `Only the author can ${change} a comment`);
}
