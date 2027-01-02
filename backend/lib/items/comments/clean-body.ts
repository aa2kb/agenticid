import { COMMENT_MAX } from "@/lib/items/comment-limit";

import { ApiProblemError } from "../../api/problem";

/** The text of a comment without the space around it, or a 422 that says what is wrong with it. */
export function cleanBody(raw: string): string {
  const text = raw.trim();
  if (!text) throw new ApiProblemError(422, "invalid_value", "body: a comment cannot be empty");
  if (text.length <= COMMENT_MAX) return text;
  throw new ApiProblemError(422, "invalid_value", `body: at most ${COMMENT_MAX} characters`);
}
