/**
 * Connected search sources : every minute, create the search instances that
 * are waiting and follow Cloudflare's sync jobs. It sends no documents, and it does nothing unless search runs with Cloudflare,
 * so the built-in matcher is never affected.
 */
import { defineScheduled } from "void";
import { reconcileMail } from "@/server/mail/reconcile";
import { runSearchSync } from "@/server/search/sync";

export const cron = "* * * * *";

export default defineScheduled(async () => {
  const [report] = await Promise.all([
    runSearchSync(),
    reconcileMail().catch(() => console.warn("Mail route check unavailable, retrying next minute")),
  ]);
  if (report.enabled && (report.created || report.ready || report.failed || report.synced || report.stopped)) console.log("Search sources", JSON.stringify(report));
});
