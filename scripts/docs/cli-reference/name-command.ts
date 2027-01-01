import type { Command } from "../../../cli/src/types";

/** The command as a person types it, such as `agenticid mail list`. */
export const nameCommand = ({ path }: Command): string => `agenticid ${path.join(" ")}`;
