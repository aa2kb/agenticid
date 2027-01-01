import type { Outcome } from "../../../support/teams-world";
import { read } from "./response";

/** The slugs of a listing of agents, in its order. */
export const slugsOf = (reply: Outcome, key: "members" | "agents" = "members"): string[] =>
  read[key](reply).map(({ slug }) => slug);
