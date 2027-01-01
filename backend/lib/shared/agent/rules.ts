/** What a new agent's name and address may be. Shared by the form and the API. */
import { slugFromName } from "@/lib/workspace/rules";

/** First and last name each; together they are the API's `displayName`. */
export const NAME_PART_MAX = 40;
export const DISPLAY_NAME_MAX = 80;

/** The `<agent>` part of `<agent>.<workspace>@mail.agenticid.cloud`: up to 31 of a-z, 0-9 and inner hyphens. */
export const AGENT_SLUG = /^[a-z0-9]([a-z0-9-]{0,29}[a-z0-9])?$/;
export const AGENT_SLUG_MAX = 31;

/**
 * Address parts no agent may take. Shorter than the workspace list on purpose: an agent address always carries its
 * workspace, so `support` or `billing` cannot collide with a platform mailbox.
 */
export const AGENT_RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "abuse",
  "agenticid",
  "aa2kb",
  "hostmaster",
  "mailer-daemon",
  "no-reply",
  "noreply",
  "postmaster",
]);

/** Agents per workspace until quotas exist. A product number. */
export const AGENT_LIMIT = 50;

export const displayName = (first: string, last: string): string =>
  [first.trim(), last.trim()].filter(Boolean).join(" ");

/** A starting address from the typed name: "Zoë", "Billing Bot" → "zoe-billing-bot". */
export function agentSlugFromName(first: string, last: string): string {
  const plain = displayName(first, last).normalize("NFKD").replaceAll(/\p{M}/gu, "");
  return slugFromName(plain).slice(0, AGENT_SLUG_MAX).replace(/-+$/, "");
}

function partError(label: string, value: string): string | null {
  if (/\p{Cc}/u.test(value)) return `${label} cannot have line breaks`;
  return value.trim().length > NAME_PART_MAX
    ? `${label} can have at most ${NAME_PART_MAX} characters`
    : null;
}

export function firstNameError(first: string): string | null {
  return first.trim() ? partError("First name", first) : "Enter a first name";
}

export function lastNameError(first: string, last: string): string | null {
  if (displayName(first, last).length > DISPLAY_NAME_MAX) {
    return `The full name can have at most ${DISPLAY_NAME_MAX} characters`;
  }
  return partError("Last name", last);
}

export function agentSlugError(slug: string): string | null {
  if (!AGENT_SLUG.test(slug)) return `Address: up to ${AGENT_SLUG_MAX} letters, numbers or hyphens`;
  return AGENT_RESERVED_SLUGS.has(slug) ? "That address is reserved" : null;
}
