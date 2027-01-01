import { DEFAULT_API_URL } from "../config/config";
import { usageError } from "../flags/usage-error";
import type { Context } from "../types";

/** A member's session goes to AgenticID only, unless another server is named on the command line itself. */
export function checkMemberServer({ apiUrl, parsed }: Context): void {
  if (apiUrl === DEFAULT_API_URL || parsed.flags["api-url"] === apiUrl) return;
  throw usageError("Specify a custom server explicitly with --api-url for a member session");
}
