import { z } from "zod";

import { jsonObject } from "@/lib/json-object";

import { cursorText } from "../api/cursor-text";
import { ApiProblemError } from "../api/problem";
import type { RowSort } from "./row-sort";
import type { Cell } from "./store";

/** The place in a sorted list: the last row shown, as its sorted value and its id. */
type RowPlace = { value: Cell; id: string };

const cursorShape = z.object({
  s: z.string(),
  d: z.enum(["asc", "desc"]),
  v: z.union([z.string(), z.number(), z.null()]),
  id: z.string(),
});

const invalidCursor = (reason: string): ApiProblemError =>
  new ApiProblemError(400, "invalid_cursor", `${reason}. Start from the first page`);

/** Page cursors of a list of rows. A cursor only works with the sort it was made for. */
export const rowCursor = {
  encode({ column, direction }: RowSort, { id, value }: RowPlace): string {
    return cursorText.encode(JSON.stringify({ s: column, d: direction, v: value, id }));
  },
  decode({ column, direction }: RowSort, cursor: string): RowPlace {
    const parsed = cursorShape.safeParse(jsonObject(cursorText.decode(cursor) ?? ""));
    if (!parsed.success) throw invalidCursor("The cursor is not valid");
    const { d: madeDirection, id, s: madeColumn, v: value } = parsed.data;
    if (madeColumn === column && madeDirection === direction) return { value, id };
    throw invalidCursor("The cursor belongs to a different sort");
  },
};
