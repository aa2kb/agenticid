/**
 * Connected search sources : every minute, create the search instances that
 * are waiting and follow Cloudflare's sync jobs. It also delivers committed record changes when the binding supports item storage,
 * so the built-in matcher is never affected.
 */
import { defineScheduled } from "void";
import { logger } from "void/log";

import { dailyDirectory } from "@/server/clerk/daily-directory";
import { readOnly } from "@/server/cutover";
import { logFailure } from "@/server/log-failure";
import { drainDeferredMail } from "@/server/mail/drain-deferred-mail";
import { reconcileMail } from "@/server/mail/reconcile";
import { runSearchSync } from "@/server/search/sync";

export const cron = "* * * * *";

export default defineScheduled(async () => {
  if (readOnly()) return;
  const [report] = await Promise.all([
    runSearchSync(),
    dailyDirectory().catch(logFailure("Clerk reconciliation incomplete, retrying")),
    drainDeferredMail().catch(logFailure("Deferred mail will retry next minute")),
    reconcileMail().catch(logFailure("Mail route check unavailable, retrying next minute")),
  ]);
  if (
    report.enabled &&
    (report.created || report.ready || report.failed || report.synced || report.stopped)
  ) {
    logger.info("Search sources", { ...report });
  }
});
