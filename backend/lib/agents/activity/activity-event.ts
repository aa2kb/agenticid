/** The kinds of activity, in the order their counts are shown. */
export const ACTIVITY_TYPES = [
  "email",
  "file",
  "team",
  "calendar",
  "tasks",
  "database",
  "repo",
  "comment",
  "search",
  "keys",
  "profile",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** One thing an agent did, or that happened to it. */
export type ActivityEvent = {
  id: string;
  type: ActivityType;
  action: string;
  title: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null } | null;
  /** The API path of the record behind the event, when this viewer may open it. */
  source: string | null;
  detail: Record<string, unknown>;
};
