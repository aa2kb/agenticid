import { mailboxes } from "@schema";
import { eq } from "void/db";

import { MAIL_DOMAIN } from "@/lib/brand";

import { configuredRoutes } from "./configured-routes";
import { isRuleFor } from "./is-rule-for";
import { needsRoute } from "./needs-route";
import type { Routes } from "./routing";
import type { Box, Rule } from "./routing-rule";
import { selectMailboxes } from "./select-mailboxes";

/** Only removes rules made for these mailboxes, never an operator's rule, a catch-all or an unrelated domain. */
async function removeRoutes(api: Routes, rules: Rule[], boxes: Box[]): Promise<void> {
  for (const rule of rules) {
    if (boxes.some((box) => isRuleFor(rule, box))) await api.remove(rule);
  }
}

/**
 * Reserves the new literal addresses before a workspace changes its name. The trigger still serializes the rename. Returns
 * the work that removes the old ones afterwards, if there is any.
 */
export async function prepareRename(
  workspaceId: string,
  slug: string,
): Promise<(() => Promise<void>) | undefined> {
  const api = configuredRoutes();
  if (!api) return undefined;
  const found = await selectMailboxes(eq(mailboxes.workspaceId, workspaceId));
  const boxes = found.filter((box) => needsRoute(box));
  if (boxes.length === 0) return undefined;
  const rules = await api.list();
  for (const { id, address } of boxes) {
    const [name] = address.split(".");
    await api.ensure({ id, address: `${name}.${slug}@${MAIL_DOMAIN}` }, rules);
  }
  return async () => removeRoutes(api, rules, boxes);
}
