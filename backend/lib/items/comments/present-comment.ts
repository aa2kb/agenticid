import type { ItemContext } from "../context";
import type { ResolvedItem } from "../item";
import type { ItemComment, StoredComment } from "./item-comment";
import { presentComments } from "./present-comments";

/** One comment as the API answers it. */
export async function presentComment(
  ctx: ItemContext,
  item: ResolvedItem,
  comment: StoredComment,
): Promise<ItemComment> {
  const [shown] = await presentComments(ctx, item, [comment]);
  if (!shown) throw new Error("The comment was not shown");
  return shown;
}
