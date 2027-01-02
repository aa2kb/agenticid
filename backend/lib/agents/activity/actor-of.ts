import type { AgentLite } from "../../teams/agents-by-id";
import type { ActivityEvent } from "./activity-event";

/** Who a stored event names as its actor. Only agents have a name here: people are known to Clerk. */
export function actorOf(
  people: ReadonlyMap<string, AgentLite>,
  { actorType, actorId }: { actorType: string; actorId: string },
): ActivityEvent["actor"] {
  if (actorType === "agent") {
    return { type: "agent", id: actorId, name: people.get(actorId)?.displayName ?? null };
  }
  if (actorType === "member") return { type: "member", id: actorId, name: null };
  return { type: "system", id: "", name: null };
}
