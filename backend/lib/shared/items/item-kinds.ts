/**
 * The permanent reference of a workspace item. One short string, `kind/id…`, names an item in the console link
 * (`/items/<ref>`), in the API (`ref`) and in the CLI. It holds only ids that never change, so a rename or a move
 * never breaks a link; the parent is read from the data each time the link is opened.
 */
export const ITEM_KIND_LIST = [
  "agent",
  "team",
  "database",
  "table",
  "row",
  "drive",
  "folder",
  "file",
  "list",
  "task",
  "calendar",
  "event",
  "inbox",
  "thread",
  "message",
] as const;
export type ItemKind = (typeof ITEM_KIND_LIST)[number];

export const KIND_LABEL: Readonly<Record<ItemKind, string>> = {
  agent: "Agent",
  team: "Team",
  database: "Database",
  table: "Table",
  row: "Database row",
  drive: "Drive",
  folder: "Folder",
  file: "File",
  list: "Task list",
  task: "Task",
  calendar: "Calendar",
  event: "Event",
  inbox: "Inbox",
  thread: "Email thread",
  message: "Email",
};
