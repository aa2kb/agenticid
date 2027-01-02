import names from "./blocklist.json";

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

/** Well-known names that no address may look like. */
export const BRANDS: readonly string[] =
  "aa2kb agenticid agenticpages apigate mixingmoons amazon apple facebook github gitlab gmail google instagram linkedin microsoft netflix paypal slack stripe telegram tiktok twitter whatsapp youtube cloudflare dropbox samsung airbnb salesforce shopify oracle adobe atlassian".split(
    " ",
  );
