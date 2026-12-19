/** What a workspace name and address may be. Shared by the form and the API. */
export const NAME_MIN = 2;
export const NAME_MAX = 60;

/** The `<workspace>` part of `<agent>.<workspace>@agenticid.cloud`: 3-32 of a-z, 0-9 and inner hyphens. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

/** Never given out by self-service: system mailboxes, product names, and our own `aa2kb` (seeded separately). */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set(
  "aa2kb abuse admin administrator agenticid api app billing demo docs help hostmaster mail no-reply noreply postmaster root sample security smtp status support test webmaster www".split(" "),
);

/** A starting address from the typed name: "Acme Labs" → "acme-labs". */
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 32)
    .replace(/-+$/, "");
}

/** Why a name cannot be used, or null. The form and the API share these two checks. */
export function nameError(name: string): string | null {
  const length = name.trim().length;
  if (length < NAME_MIN) return `Name needs at least ${NAME_MIN} characters`;
  return length > NAME_MAX ? `Name can have at most ${NAME_MAX} characters` : null;
}

/** Why an address cannot be used, or null. "Taken" is only known to the server. */
export function slugError(slug: string): string | null {
  const value = slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(value)) return "Address: 3 to 32 letters, numbers or hyphens";
  return RESERVED_SLUGS.has(value) ? "That address is reserved" : null;
}

/** How many workspaces one person may create. */
export const WORKSPACE_LIMIT = 3;
export const WORKSPACE_LIMIT_MESSAGE = `You've created ${WORKSPACE_LIMIT} teams, the most allowed`;
