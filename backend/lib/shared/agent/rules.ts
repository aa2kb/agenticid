/** What a new agent's name and address may be. Shared by the form and the API. */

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
