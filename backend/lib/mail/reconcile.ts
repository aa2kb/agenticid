import { mailboxes } from "@schema";
import { and, eq } from "void/db";
import { logger } from "void/log";

import { MAIL_DOMAIN } from "@/lib/brand";
import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { fresh, matches, owned, owner, routing } from "./routing";
import type { Box, Rule } from "./routing";

const columns = { id: mailboxes.id, address: mailboxes.address, status: mailboxes.status };
type Row = Pick<typeof mailboxes.$inferSelect, "status" | "id" | "address">;
type Routes = NonNullable<ReturnType<typeof routing>>;
const wanted = (box: Row) => box.status !== "disabled" && box.address.endsWith(`@${MAIL_DOMAIN}`);
const live = (rule: Rule, box: Box): boolean => rule.enabled && matches(rule, box);
const setStatus = (box: Row, status: "active" | "pending") =>
  db
    .update(mailboxes)
    .set({ status })
    .where(
      and(
        eq(mailboxes.id, box.id),
        eq(mailboxes.address, box.address),
        eq(mailboxes.status, box.status),
      ),
    );

/** Only remove rules created for a mailbox, never an operator's rule, a catch-all or an unrelated domain. */
export async function removeRoutes(api: Routes, rules: Rule[], boxes: Box[]): Promise<void> {
  for (const rule of rules) {
    if (boxes.some((box) => matches(rule, box))) await api.remove(rule);
  }
}

/** Reserve the new literal addresses before changing a workspace. The trigger still serializes the rename. */
export async function prepareRename(
  workspaceId: string,
  slug: string,
): Promise<(() => Promise<void>) | undefined> {
  const api = routing();
  if (!api) return;
  const boxes = (
    await db.select(columns).from(mailboxes).where(eq(mailboxes.workspaceId, workspaceId))
  ).filter(wanted);
  if (boxes.length === 0) return;
  const rules = await api.list();
  for (const box of boxes) {
    await api.ensure(
      { id: box.id, address: `${box.address.split(".")[0]}.${slug}@${MAIL_DOMAIN}` },
      rules,
    );
  }
  return async () => removeRoutes(api, rules, boxes);
}

export async function reconcileMail(api = routing()): Promise<void> {
  if (!api) return;
  const rules = await api.list();
  const boxes = await db.select(columns).from(mailboxes);
  const required = boxes.filter(wanted);
  let budget = 12;
  const failures: string[] = [];
  // Leave a short window for a create or rename whose reservation precedes its D1 transaction.
  // Iterate over a copy, because each removal takes the rule out of `rules`.
  for (const rule of rules.slice()) {
    if (!budget || !owned(rule) || required.some((box) => matches(rule, box))) continue;
    if (
      boxes.some((box) => !box.address.endsWith(`@${MAIL_DOMAIN}`) && owner(rule)?.[1] === box.id)
    ) {
      continue;
    }
    if (fresh(rule)) continue;
    budget--;
    try {
      await api.remove(rule);
      rules.splice(rules.indexOf(rule), 1);
    } catch (error) {
      failures.push(errorKind(error));
    }
  }
  for (const box of required) {
    if (rules.some((r) => live(r, box))) {
      if (box.status === "pending") await setStatus(box, "active");
      continue;
    }
    if (box.status === "active") await setStatus(box, "pending");
    if (!budget) continue;
    budget--;
    try {
      await api.ensure(box, rules);
      await setStatus({ ...box, status: "pending" }, "active");
    } catch (error) {
      failures.push(errorKind(error));
    }
  }
  if (failures.length > 0) logger.warn("Mailbox routing repairs pending", { failures });
}
