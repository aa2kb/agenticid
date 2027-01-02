import { checkSnippet } from "./check-snippet.ts";
import { checkStoredMail } from "./check-stored-mail.ts";
import type { MailStore } from "./check-stored-mail.ts";
import { deliverMail } from "./deliver-mail.ts";
import { HTML_MAIL, RECIPIENT, TEXT_MAIL, UNKNOWN_RECIPIENT } from "./sample-mails.ts";

type Checks = { origin: string; store: MailStore; listSnippets: () => Promise<readonly unknown[]> };

/** Delivers the sample mails to the running Worker and checks what it kept. */
export async function checkMails({ origin, store, listSnippets }: Checks): Promise<void> {
  const accepted = await deliverMail(origin, { to: RECIPIENT, mail: TEXT_MAIL });
  console.log(`deliver ${RECIPIENT}: ${accepted}`);
  const refused = await deliverMail(origin, { to: UNKNOWN_RECIPIENT, mail: TEXT_MAIL });
  console.log(`deliver nobody.sampletenant@: ${refused}`);
  console.log(await checkStoredMail(store, TEXT_MAIL));

  // Tests use a stand-in for workerd's own HTMLRewriter, so an HTML mail is checked here.
  const html = await deliverMail(origin, { to: RECIPIENT, mail: HTML_MAIL });
  console.log(`deliver HTML mail: ${html}`);
  console.log(checkSnippet(await listSnippets()));
}
