import { messages } from "@schema";
import type { SQL } from "void/db";
import { and, eq, isNull } from "void/db";

import { containsText } from "../inbox/contains-text";
import { olderThan } from "../inbox/older-than";
import { searchText } from "../inbox/search-text";

export type OwnFilter = {
  direction?: "in" | "out" | undefined;
  thread?: string | undefined;
  unread?: boolean | undefined;
  q?: string | undefined;
  limit: number;
  cursor?: string | undefined;
};

const searched = [messages.subject, messages.fromName, messages.fromAddress];

/** The conditions of a mail filter; an unset part is undefined. It does not say whose mail: `selectOwn` does. */
export function ownConditions(filter: OwnFilter): (SQL | undefined)[] {
  const { direction, thread, unread, q: query, cursor } = filter;
  const text = searchText(query);
  return [
    direction ? eq(messages.direction, direction) : undefined,
    thread ? eq(messages.threadId, thread) : undefined,
    unread ? and(eq(messages.direction, "in"), isNull(messages.readAt)) : undefined,
    text ? containsText(searched, text) : undefined,
    olderThan(cursor),
  ];
}
