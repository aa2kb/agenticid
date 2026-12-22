/**
 * The permanent reference of a workspace item . One short string, `kind/id…`,
 * names an item in the console link (`/items/<ref>`), in the API (`ref`) and in the CLI. It holds only ids that never
 * change, so a rename or a move never breaks a link; the parent is read from the data each time the link is opened.
 */
import { APP_URL } from "../brand";

/** Each kind and how many id segments its ref has (a row: database, table key, row id). */
export const ITEM_KINDS = {
  agent: 1,
  team: 1,
  database: 1,
  table: 2,
  row: 3,
  drive: 1,
  folder: 1,
  file: 1,
  list: 1,
  task: 1,
  calendar: 1,
  event: 1,
  inbox: 1,
  thread: 1,
  message: 1,
} as const;

export type ItemKind = keyof typeof ITEM_KINDS;
export const ITEM_KIND_LIST = Object.keys(ITEM_KINDS) as ItemKind[];

export type ItemRef = { kind: ItemKind; ids: string[] };

/** The console address of every item: a full page in the workspace. */
export const ITEM_PATH = "/items";

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

export const isItemKind = (value: string): value is ItemKind =>
  Object.hasOwn(ITEM_KINDS, value);

/** The canonical string of a ref: `row/db_1/orders/rw_9`. */
export const refString = (ref: ItemRef): string =>
  [ref.kind, ...ref.ids].join("/");

export const itemRef = (kind: ItemKind, ...ids: string[]): ItemRef => ({
  kind,
  ids,
});

/** The permanent link of an item, on the app's own address. */
export const itemUrl = (
  ref: ItemRef | string,
  origin: string = APP_URL,
): string =>
  `${origin}${ITEM_PATH}/${typeof ref === "string" ? ref : refString(ref)}`;

/** The in-app path (no origin) of an item's full page. */
export const itemPath = (ref: ItemRef | string): string =>
  `${ITEM_PATH}/${typeof ref === "string" ? ref : refString(ref)}`;

/**
 * Reads a ref string, or a full permanent link (any origin, with `/items/` in front; a link from before the console moved to the root, with
 * `/app/items/`, still reads), and returns it canonical.
 * Returns null for anything that is not a well-formed ref; it never guesses.
 */
export function parseRef(input: string): ItemRef | null {
  let text = input.trim();
  const at = text.indexOf(`${ITEM_PATH}/`);
  if (at >= 0) text = text.slice(at + ITEM_PATH.length + 1);
  text = text.replace(/[?#].*$/, "").replace(/\/+$/, "");
  const parts = text.split("/").map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return "";
    }
  });
  const [kind, ...ids] = parts;
  if (!kind || !isItemKind(kind)) return null;
  if (ids.length !== ITEM_KINDS[kind] || !ids.every((id) => SEGMENT.test(id)))
    return null;
  return { kind, ids };
}

/** The parts of a ref in one place, for the kinds that are owned by an id of another kind. */
export const KIND_LABEL: Record<ItemKind, string> = {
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

/** The longest comment, in characters. */
export const COMMENT_MAX = 2000;
