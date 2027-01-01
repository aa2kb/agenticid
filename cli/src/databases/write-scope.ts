import type { Database } from "@/lib/api/operations";

/** Says whose database it is: personal, or a team's. */
export function writeScope({ scope }: Database): string {
  return scope.type === "team" ? `team ${scope.teamName ?? ""}`.trim() : "personal";
}
