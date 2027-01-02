import type { ItemKind } from "./item-kinds";

export type ItemRef = { kind: ItemKind; ids: string[] };

/** The ref of an item from its kind and its ids, outermost first. */
export const itemRef = (kind: ItemKind, ...ids: string[]): ItemRef => ({ kind, ids });
