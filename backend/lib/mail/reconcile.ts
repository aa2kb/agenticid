import { mailboxes } from "@schema";
import { and, eq } from "void/db";
import { logger } from "void/log";

import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { configuredRoutes } from "./configured-routes";
import { isOrphanRule } from "./is-orphan-rule";
import { isRuleFor } from "./is-rule-for";
import { needsRoute } from "./needs-route";
import type { Routes } from "./routing";
import type { Rule } from "./routing-rule";
import { selectMailboxes } from "./select-mailboxes";
import type { MailboxRow } from "./select-mailboxes";

/** The most changes at the provider in one run. */
const MAX_CHANGES = 12;

/** Changes the status only while the mailbox is still as it was read. */
async function setStatus(box: MailboxRow, status: "active" | "pending"): Promise<void> {
  if (box.status === status) return;
  const unchanged = and(
    eq(mailboxes.id, box.id),
    eq(mailboxes.address, box.address),
    eq(mailboxes.status, box.status),
  );
  await db.update(mailboxes).set({ status }).where(unchanged);
}

/** Runs one repair and answers what kind of failure it met, if any. */
async function failureOf(repair: () => Promise<void>): Promise<string[]> {
  try {
    await repair();
    return [];
  } catch (error) {
    return [errorKind(error)];
  }
}

async function removeRule(api: Routes, rule: Rule, rules: Rule[]): Promise<void> {
  await api.remove(rule);
  rules.splice(rules.indexOf(rule), 1);
}

async function addRoute(api: Routes, box: MailboxRow, rules: Rule[]): Promise<void> {
  await api.ensure(box, rules);
  await setStatus({ ...box, status: "pending" }, "active");
}

/**
 * Brings the mail routes in line with the mailboxes: removes the rules we made that no mailbox needs, adds the missing ones
 * and marks each mailbox active only while its route is live. What does not fit in one run waits for the next.
 */
export async function reconcileMail(api: Routes | null = configuredRoutes()): Promise<void> {
  if (!api) return;
  const rules = await api.list();
  const boxes = await selectMailboxes();
  const orphans = rules.filter((rule) => isOrphanRule(rule, boxes)).slice(0, MAX_CHANGES);
  let budget = MAX_CHANGES - orphans.length;
  const failures: string[] = [];
  for (const rule of orphans) {
    failures.push(...(await failureOf(async () => removeRule(api, rule, rules))));
  }
  for (const box of boxes.filter((row) => needsRoute(row))) {
    const isLive = rules.some((rule) => rule.enabled && isRuleFor(rule, box));
    await setStatus(box, isLive ? "active" : "pending");
    if (isLive || budget === 0) continue;
    budget -= 1;
    failures.push(...(await failureOf(async () => addRoute(api, box, rules))));
  }
  if (failures.length > 0) logger.warn("Mailbox routing repairs pending", { failures });
}
