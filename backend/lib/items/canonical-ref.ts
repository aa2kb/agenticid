import { itemRef } from "@/lib/items/item-ref";
import type { ItemRef } from "@/lib/items/item-ref";

import { nullWhenRefused } from "../api/null-when-refused";
import { agentRowFor } from "./agent-row";
import type { ItemContext } from "./context";

/** The ref as stored for comments: ids only, so an agent slug becomes the agent's id. */
export async function canonicalRef(ctx: ItemContext, ref: ItemRef): Promise<ItemRef> {
  if (ref.kind !== "agent" && ref.kind !== "calendar" && ref.kind !== "inbox") return ref;
  const [agentRef = ""] = ref.ids;
  const agent = await agentRowFor(ctx, agentRef).catch(nullWhenRefused);
  return agent ? itemRef(ref.kind, agent.id) : ref;
}
