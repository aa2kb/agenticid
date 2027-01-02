import { KIND_LABEL } from "@/lib/items/item-kinds";
/**
 * Opens an item by its ref: its title, details, current parent and breadcrumbs, and what the asker may do with its
 * discussion. Every kind goes through the access check its own area already has; a missing item and an item the asker may
 * not open give the same 404, and the answer names no parent the asker cannot open. The parent is read from today's data,
 * so a rename or a move never breaks a link.
 */
import { itemPath } from "@/lib/items/item-path";
import type { ItemRef } from "@/lib/items/item-ref";
import { itemUrl } from "@/lib/items/item-url";
import { refString } from "@/lib/items/ref-string";

import { notFound } from "../api/not-found";
import { canonicalRef } from "./canonical-ref";
import type { ItemContext } from "./context";
import { isMissing } from "./is-missing";
import type { KindItem, ResolvedItem } from "./item";
import { kindItem } from "./kind-item";
import type { ReadRows } from "./open-rows";

export type OpenedItem = {
  item: ResolvedItem;
  /** The text a search may show for a row, built from its currently searchable fields only. */
  text: string | null;
  rowUpdatedAt: number | undefined;
};

function present(ctx: ItemContext, ref: ItemRef, opened: KindItem): OpenedItem {
  const { comment, text, rowUpdatedAt, ...shown } = opened;
  const name = refString(ref);
  const path = itemPath(ref);
  const item: ResolvedItem = {
    ...shown,
    ref: name,
    kind: ref.kind,
    id: ref.ids.at(-1) ?? "",
    typeLabel: KIND_LABEL[ref.kind],
    url: itemUrl(ref),
    path,
    breadcrumbs: [...shown.breadcrumbs, { label: shown.title, path, ref: name }],
    access: { read: true, comment: comment && (ctx.console || ctx.agentId === ctx.me.id) },
  };
  return { item, text: text ?? null, rowUpdatedAt };
}

/** Opens an item for the asker, or throws the one 404 for missing, hidden and revoked alike. */
export async function openItem(
  ctx: ItemContext,
  input: ItemRef,
  readRows: ReadRows,
): Promise<OpenedItem> {
  try {
    const ref = await canonicalRef(ctx, input);
    return present(ctx, ref, await kindItem(ctx, ref, readRows));
  } catch (error) {
    if (isMissing(error)) throw notFound();
    throw error;
  }
}
