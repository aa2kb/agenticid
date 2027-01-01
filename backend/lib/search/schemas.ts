/** What a search takes and answers, with the texts of the API reference. */
import { z } from "@hono/zod-openapi";

const MAX_QUERY = 400;
const MAX_SCOPE = 600;
const MAX_CURSOR = 300;

export const searchQuery = z.object({
  query: z.string().min(1).max(MAX_QUERY).openapi({
    description:
      "What to look for: words or a short question. Matches by keyword and by meaning. A typed `in:<scope>` works as well as `scope`",
    example: "invoice from March",
  }),
  scope: z.string().max(MAX_SCOPE).optional().openapi({
    description:
      "Where to look: `all` (default, every source you may open now), an area (`drive`, `inbox`, `databases`, `tasks`, `calendar`, `agents`) or the reference or permanent link of a drive, folder, database, table, task list, calendar or inbox. A location you may not open and one that does not exist give the same 404",
    example: "drive",
  }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .openapi({ description: "At most 50; default 20" }),
  cursor: z
    .string()
    .max(MAX_CURSOR)
    .optional()
    .openapi({ description: "`next` from the previous page of the same search" }),
});

const pathPart = z.object({ label: z.string(), ref: z.string().nullable(), path: z.string() });

export const resultSchema = z
  .object({
    ref: z.string().openapi({ description: "The item's permanent reference" }),
    kind: z.string(),
    typeLabel: z.string(),
    title: z.string(),
    snippet: z.string().openapi({
      description: "A short text from the item, read again at query time and safe to show",
    }),
    path: z
      .array(pathPart)
      .openapi({ description: "Where it lives now (only places you may open), outermost first" }),
    date: z.string().nullable().openapi({ description: "When the item last changed, when known" }),
    url: z.string().openapi({ description: "The permanent link" }),
    link: z.string().openapi({ description: "The console path of the permanent link" }),
  })
  .openapi("SearchResult");

export const searchPageSchema = z
  .object({
    query: z.string(),
    scope: z.object({ value: z.string(), label: z.string() }),
    results: z
      .array(resultSchema)
      .openapi({ description: "Best match first. A match you may no longer open is never listed" }),
    next: z
      .string()
      .nullable()
      .openapi({ description: "Pass as `cursor` for the next page; null on the last page" }),
  })
  .openapi("SearchPage");
