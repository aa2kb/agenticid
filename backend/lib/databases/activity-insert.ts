import { newId } from "../ids";
import type { Who } from "./access";
import type { Condition, Statement } from "./store";

type Activity = {
  /** The row's id in `record_refs`. */
  refId: string;
  action: string;
  changes: readonly unknown[];
  at: number;
  /** Writes the entry only when this holds, so that a change that lost leaves none. */
  when?: Condition;
};

/** One activity entry in a row's timeline, for the transaction of the change it records. */
export function activityInsert(
  who: Who,
  { action, at, changes, refId, when }: Activity,
): Statement {
  const entry = [newId("tl"), refId, action, who.agentId, JSON.stringify(changes), at];
  const insert = `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "changes_json", "created_at") SELECT ?, ?, 'activity', ?, 'agent', ?, '', ?, ?`;
  if (!when) return { sql: insert, params: entry };
  return { sql: `${insert} WHERE ${when.sql}`, params: [...entry, ...when.params] };
}
