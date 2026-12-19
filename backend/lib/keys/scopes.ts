/** What a key may do. Every agent key reads its own identity, mail and drives; manager agents also manage the directory independently of the access role. */
export const MAIL_SELF = "mail:self";
export const DRIVE_SELF = "drive:self";
export const AGENTS_WRITE = "agents:write";
export type Scope = typeof MAIL_SELF | typeof DRIVE_SELF | typeof AGENTS_WRITE;

/** The scopes a new key of an agent gets: never more than the agent's own permission. */
export const scopesFor = (permissions: string): Scope[] =>
  permissions === AGENTS_WRITE ? [MAIL_SELF, DRIVE_SELF, AGENTS_WRITE] : [MAIL_SELF, DRIVE_SELF];
