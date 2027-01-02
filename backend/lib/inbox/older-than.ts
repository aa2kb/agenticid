import { messages } from "@schema";
import type { SQL } from "void/db";
import { and, eq, lt, or } from "void/db";

import { messageCursor } from "./message-cursor";

/** Matches the messages after the cursor, newest first. Without a cursor, or with one that is not ours, it matches all. */
export function olderThan(cursor: string | undefined): SQL | undefined {
  const place = messageCursor.read(cursor);
  if (!place) return undefined;
  const at = new Date(place.at);
  return or(
    lt(messages.receivedAt, at),
    and(eq(messages.receivedAt, at), lt(messages.id, place.id)),
  );
}
