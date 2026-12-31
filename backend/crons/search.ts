import { readOnly } from "@/server/cutover";
/**
 * Connected search sources : every minute, create the search instances that
 * are waiting and follow Cloudflare's sync jobs. It sends no documents, and it does nothing unless search runs with Cloudflare,
 * so the built-in matcher is never affected.
 */
import { defineScheduled } from "void";
import { drainDeferredMail } from "@/server/mail/deferred";
import { reconcileMail } from "@/server/mail/reconcile";
import { runSearchSync } from "@/server/search/sync";

export const cron = "* * * * *";

export default defineScheduled(async () => {
  if (readOnly()) return;
  const [report] = await Promise.all([
    runSearchSync(),
    drainDeferredMail().catch(() => console.warn("Deferred mail will retry next minute")),
    reconcileMail().catch(() => console.warn("Mail route check unavailable, retrying next minute")),
  ]);
  if (report.enabled && (report.created || report.ready || report.failed || report.synced || report.stopped)) console.log("Search sources", JSON.stringify(report));
});
