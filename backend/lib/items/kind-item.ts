import type { ItemKind } from "@/lib/items/item-kinds";
import type { ItemRef } from "@/lib/items/item-ref";

import type { ItemContext } from "./context";
import type { KindItem } from "./item";
import { agentItem } from "./kinds/agent";
import { calendarItem } from "./kinds/calendar";
import { databaseItem } from "./kinds/database";
import { driveItem } from "./kinds/drive";
import { eventItem } from "./kinds/event";
import { inboxItem } from "./kinds/inbox";
import { listItem } from "./kinds/list";
import { messageItem } from "./kinds/message";
import { nodeItem } from "./kinds/node";
import { rowItem } from "./kinds/row";
import { tableItem } from "./kinds/table";
import { taskItem } from "./kinds/task";
import { teamItem } from "./kinds/team";
import { threadItem } from "./kinds/thread";
import type { ReadRows } from "./open-rows";
import { rowPlace } from "./row-place";

type OneId = Exclude<ItemKind, "table" | "row">;

const OPENERS: Readonly<Record<OneId, (ctx: ItemContext, id: string) => Promise<KindItem>>> = {
  agent: agentItem,
  team: teamItem,
  database: databaseItem,
  drive: driveItem,
  folder: async (ctx, id) => nodeItem(ctx, "folder", id),
  file: async (ctx, id) => nodeItem(ctx, "file", id),
  list: listItem,
  task: taskItem,
  calendar: calendarItem,
  event: eventItem,
  inbox: inboxItem,
  thread: threadItem,
  message: messageItem,
};

/** Opens an item through the access check of its own area. `readRows` says how a database row is read: alone or with others. */
export async function kindItem(
  ctx: ItemContext,
  ref: ItemRef,
  readRows: ReadRows,
): Promise<KindItem> {
  const place = rowPlace(ref);
  if (ref.kind === "row") return rowItem(readRows, place);
  if (ref.kind === "table") return tableItem(ctx, place.databaseId, place.tableKey);
  const [id = ""] = ref.ids;
  return OPENERS[ref.kind](ctx, id);
}
