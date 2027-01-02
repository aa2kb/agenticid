import type { ItemKind } from "@/lib/items/item-kinds";

import type { Scope } from "./scope";

type Area = {
  label: string;
  kinds: readonly ItemKind[];
  /** The record kinds the area reads from the workspace index. */
  records: readonly string[];
};

const AREAS: Record<string, Area> = {
  drive: { label: "Drive", kinds: ["drive", "folder", "file"], records: [] },
  inbox: { label: "Inbox", kinds: ["inbox", "thread", "message"], records: ["message"] },
  databases: { label: "Databases", kinds: ["database", "table", "row"], records: ["database"] },
  tasks: { label: "Tasks", kinds: ["list", "task"], records: ["task", "list"] },
  calendar: { label: "Calendar", kinds: ["calendar", "event"], records: ["event"] },
  agents: { label: "Agents", kinds: ["agent"], records: ["agent"] },
};

/** The scope of each area of the console, by the name it is asked with. */
export const AREA_SCOPES: ReadonlyMap<string, Scope> = new Map(
  Object.entries(AREAS).map(([value, { label, kinds, records }]) => [
    value,
    {
      value,
      label,
      drive: value === "drive",
      records: records.length > 0,
      tables: value === "databases",
      inside: null,
      kinds: new Set(kinds),
      recordKinds: records.length > 0 ? records : null,
    },
  ]),
);
