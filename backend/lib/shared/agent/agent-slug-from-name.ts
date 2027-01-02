import { slugFromName } from "@/lib/workspace/slug-from-name";

import { displayName } from "./display-name";
import { AGENT_SLUG_MAX } from "./rules";

/** A starting address from the typed name: "Zoë", "Billing Bot" → "zoe-billing-bot". */
export function agentSlugFromName(first: string, last: string): string {
  const plain = displayName(first, last).normalize("NFKD").replaceAll(/\p{M}/gu, "");
  return slugFromName(plain).slice(0, AGENT_SLUG_MAX).replace(/-+$/, "");
}
