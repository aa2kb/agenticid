/** What a workspace name and address may be. Shared by the form and the API. */
import names from "./blocklist.json";

export const NAME_MIN = 2;
export const NAME_MAX = 60;

/** The `<workspace>` part of `<agent>.<workspace>@mail.agenticid.cloud`: 3-32 of a-z, 0-9 and inner hyphens. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

/** Never given out by self-service: system mailboxes, product names, and our own `aa2kb` (seeded separately). */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  ...names.map((name) => name.toLowerCase()),
  ..."aa2kb abuse admin administrator agenticid api app billing demo docs help hostmaster mail no-reply noreply postmaster root sample security smtp status support test webmaster www".split(
    " ",
  ),
  ..."content accounts api-reference assets auth callback cdn clerk cloud console dashboard dev dns ftp git health imap internal localhost logs metrics mx ns origin pop pop3 prod proxy relay sandbox sso ssh staging static team teams v webhooks ws wss clk clk2 clkmail cf-bounce cf2024-1 dmarc domainkey".split(
    " ",
  ),
  ..."asshole bastard bitch bullshit cunt dick fuck fucking motherfucker nazi porn pussy racist rape shit slut whore impersonation moderator staff official verified fraud scam phishing".split(
    " ",
  ),
]);

const brands =
  "aa2kb agenticid agenticpages apigate mixingmoons amazon apple facebook github gitlab gmail google instagram linkedin microsoft netflix paypal slack stripe telegram tiktok twitter whatsapp youtube cloudflare dropbox samsung airbnb salesforce shopify oracle adobe atlassian".split(
    " ",
  );
const folded = (s: string): string =>
  s.replaceAll("-", "").replaceAll(
    /[01345789]/g,
    (n) =>
      (
        {
          "0": "o",
          "1": "i",
          "3": "e",
          "4": "a",
          "5": "s",
          "7": "t",
          "8": "b",
          "9": "g",
        } as Record<string, string>
      )[n]!,
  );
const lookalikes = brands.map((brand) => folded(brand).replaceAll("l", "i"));

export function reservedSlug(value: string): boolean {
  const word = value.toLowerCase();
  const base = word.replace(/-?[0-9]+$/, "");
  const simple = folded(word).replaceAll("l", "i");
  return (
    word.startsWith("xn--") ||
    RESERVED_SLUGS.has(word) ||
    RESERVED_SLUGS.has(base) ||
    /^v\d+(?:-\d+)*$/.test(word) ||
    RESERVED_SLUGS.has(word.replaceAll("-", "")) ||
    lookalikes.some((brand) => simple.includes(brand))
  );
}

/** A starting address from the typed name: "Acme Labs" → "acme-labs". */
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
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
  return reservedSlug(value) ? "That address is reserved" : null;
}

/** How many workspaces one person may create. */
export const WORKSPACE_LIMIT = 3;
export const WORKSPACE_LIMIT_MESSAGE = `You've created ${WORKSPACE_LIMIT} teams, the most allowed`;
