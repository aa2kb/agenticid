import { z } from "zod";

import { commentSchema, commentsSchema } from "@/server/items/schemas";

import { api } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";

export const posted = z.object({ comment: commentSchema });

export function say(
  who: Person,
  ref: string,
  message: string | { body: string; parentId: string },
): ReturnType<typeof api> {
  const content = typeof message === "string" ? { body: message } : message;
  return api(who, "POST", "/v1/items/comments", { ref, ...content });
}

export function comments(who: Person, ref: string, query = ""): ReturnType<typeof api> {
  return api(who, "GET", `/v1/items/comments?ref=${encodeURIComponent(ref)}${query}`);
}

export async function discussion(
  who: Person,
  ref: string,
  query = "",
): Promise<z.infer<typeof commentsSchema>> {
  return commentsSchema.parse((await comments(who, ref, query)).data);
}
