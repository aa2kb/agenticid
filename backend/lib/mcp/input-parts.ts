/** Arguments that several tools share. */
import { z } from "@hono/zod-openapi";

const ID_MAX = 64;
const REF_MAX = 600;
const CURSOR_MAX = 100;

/** Lets an Admin read as another agent of the workspace. */
export const READ_TARGET = {
  agent: z
    .string()
    .min(1)
    .optional()
    .describe("Agent id or slug for this read only. Another agent requires Admin."),
};

export const requiredId = z.string().min(1).max(ID_MAX);
export const optionalId = z.string().max(ID_MAX).optional();
export const pageLimit = z.number().int().min(1).max(100);
export const pageCursor = z
  .string()
  .max(CURSOR_MAX)
  .optional()
  .describe("The `next` value of the previous page");
export const itemReference = z
  .string()
  .min(1)
  .max(REF_MAX)
  .describe(
    "An item reference such as task/tk_…, row/<database>/<table>/<row> or file/…, or the item's permanent link",
  );
