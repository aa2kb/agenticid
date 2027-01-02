import { ApiProblemError } from "../api/problem";
import { atLeast } from "./access";
import type { Role } from "./access";

const TITLES: Readonly<Record<Role, string>> = {
  viewer: "Viewer",
  commenter: "Commenter",
  editor: "Editor",
  owner: "Owner",
};

/** Refuses with 403 a caller whose role is below the needed one. `action` opens the message, such as "Adding rows". */
export function requireRole(role: Role, needed: Role, action: string): void {
  if (atLeast(role, needed)) return;
  const higher = needed === "owner" ? "" : " or higher";
  throw new ApiProblemError(
    403,
    "forbidden",
    `${action} needs the ${TITLES[needed]} role${higher} on this database`,
  );
}
