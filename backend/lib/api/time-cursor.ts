import { cursorText } from "./cursor-text";
import { ApiProblemError } from "./problem";

/** The place in a list ordered by time: the last entry shown, as its time and its id. */
export const timeCursor = {
  encode: (time: number, id: string): string => cursorText.encode(`${time}|${id}`),
  decode: (cursor: string): [time: number, id: string] => {
    const [time, id] = cursorText.decode(cursor)?.split("|") ?? [];
    if (time && id && Number.isFinite(Number(time))) return [Number(time), id];
    throw new ApiProblemError(
      400,
      "invalid_cursor",
      "The cursor is not valid. Start from the first page",
    );
  },
};
