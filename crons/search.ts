/**
 * Connected search sources : every minute, create the search instances that
 * are waiting and follow Cloudflare's sync jobs. It sends no documents, and it does nothing unless search runs with Cloudflare,
 * so the built-in matcher is never affected.
 */
import { defineScheduled } from "void";
import { runSearchSync } from "@/server/search/sync";

export const cron = "* * * * *";

export default defineScheduled(async () => {
  const report = await runSearchSync();
  if (report.enabled && (report.created || report.ready || report.failed || report.synced || report.stopped)) console.log("Search sources", JSON.stringify(report));
});
