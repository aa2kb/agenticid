import type { SQL, SQLWrapper } from "void/db";
import { or, sql } from "void/db";

/** Matches rows where one of the columns contains the text. There are no wildcards, and letter case is ignored. */
export const containsText = (columns: readonly SQLWrapper[], text: string): SQL | undefined =>
  or(...columns.map((column) => sql`strpos(lower(${column}), lower(${text})) > 0`));
