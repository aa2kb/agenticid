import type { Area, Crumb } from "./item";

/** The console areas, as the first breadcrumb of an item. */
export const AREA_CRUMBS: Readonly<Record<Area, Crumb>> = {
  agents: { label: "Agents", path: "/agents", ref: null },
  "org-chart": { label: "Org chart", path: "/org-chart", ref: null },
  databases: { label: "Databases", path: "/databases", ref: null },
  drive: { label: "Drive", path: "/drive", ref: null },
  tasks: { label: "Tasks", path: "/tasks", ref: null },
  calendar: { label: "Calendar", path: "/calendar", ref: null },
  inbox: { label: "Inbox", path: "/inbox", ref: null },
};
