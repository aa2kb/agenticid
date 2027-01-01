import { z } from "zod";

import type { Row } from "./store";

const countRow = z.tuple([z.object({ n: z.number() })]);

/** The number a `SELECT COUNT(*) AS n` answered. */
export function readCount(rows: readonly Row[] | undefined): number {
  const [{ n: total }] = countRow.parse(rows);
  return total;
}
