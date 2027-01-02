/** Where the Agents screen opens, read from its address. */
export type AgentsStart = { team: string | null; view: "list" | "cards"; q: string };

/** The team, the view and the member search of the address; an empty team counts as none. */
export const agentsStart = ({ q: search, team, view }: Record<string, string>): AgentsStart => ({
  team: team === undefined || team === "" ? null : team,
  view: view === "list" ? "list" : "cards",
  q: search ?? "",
});
