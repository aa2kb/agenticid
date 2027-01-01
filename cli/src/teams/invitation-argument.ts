import type { Positional } from "../types";

/** The invitation a command works on. */
export const INVITATION_ARGUMENT: Positional = {
  name: "id",
  description: "Invitation id",
  required: true,
};
