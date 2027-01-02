import type { ItemRef } from "./item-ref";

/** The canonical string of a ref: `row/db_1/orders/rw_9`. */
export const refString = (ref: ItemRef): string => [ref.kind, ...ref.ids].join("/");
