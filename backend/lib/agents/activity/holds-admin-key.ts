import type { Caller } from "../../teams/caller";

/** Whether the caller is an agent with the Admin role, which may read for another agent by naming it (`?agent=`). */
export const holdsAdminKey = ({ actorType, keyAdmin }: Caller): boolean =>
  actorType === "agent" && keyAdmin === true;
