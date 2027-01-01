import type { Positional } from "../types";

/** The workspace part of every mail address. */
export const SLUG_ARGUMENT: Positional = {
  name: "slug",
  required: true,
  description: "Workspace part of the mail address",
};
