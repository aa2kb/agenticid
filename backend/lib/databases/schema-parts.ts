import { z } from "@hono/zod-openapi";

/** What an agent, a team, a person or the workspace may do on a database. */
export const roleSchema = z.enum(["viewer", "commenter", "editor", "owner"]);
/** A value of a field as the API shows it. */
export const valueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
/** A yes or no in a query string. */
export const flagSchema = z.enum(["true", "false", "1", "0"]);
