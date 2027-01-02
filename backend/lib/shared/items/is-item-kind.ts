import { KIND_LABEL } from "./item-kinds";
import type { ItemKind } from "./item-kinds";

/** True for a kind of item that can have a ref. */
export const isItemKind = (value: string): value is ItemKind => Object.hasOwn(KIND_LABEL, value);
