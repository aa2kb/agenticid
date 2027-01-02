import { jsonObject } from "@/lib/json-object";

import { cursorText } from "../api/cursor-text";
import { ApiProblemError } from "../api/problem";
import { MAX_WINDOW } from "./types";

const inWindow = (offset: unknown): offset is number =>
  typeof offset === "number" && Number.isInteger(offset) && offset >= 0 && offset < MAX_WINDOW;

/** The cursor of a search: where the next page starts, and the fingerprint of the search it belongs to. */
export const searchCursor = {
  at: (offset: number, print: string): string =>
    cursorText.encode(JSON.stringify({ o: offset, f: print })),
  /** Where the asked page starts. Refuses a cursor that was made for another search. */
  offset(cursor: string | undefined, print: string): number {
    if (!cursor) return 0;
    const { o: offset, f: madeFor } = jsonObject(cursorText.decode(cursor) ?? "");
    if (madeFor === print && inWindow(offset)) return offset;
    throw new ApiProblemError(
      400,
      "invalid_cursor",
      "The cursor is not valid for this search. Start from the first page",
    );
  },
};
