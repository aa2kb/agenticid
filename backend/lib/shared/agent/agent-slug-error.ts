import { AGENT_RESERVED_SLUGS, AGENT_SLUG, AGENT_SLUG_MAX } from "./rules";

/** Why an agent cannot have this address, or null. */
export function agentSlugError(slug: string): string | null {
  if (!AGENT_SLUG.test(slug)) return `Address: up to ${AGENT_SLUG_MAX} letters, numbers or hyphens`;
  return AGENT_RESERVED_SLUGS.has(slug) ? "That address is reserved" : null;
}
