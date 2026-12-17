import { useMemo } from "react";
import { databaseApi } from "@/lib/databases/api";
import type { Database } from "@/lib/databases/types";
import { useLoad } from "./use-load";

export type Directory = {
  /** The agents an owner can pick from (empty for everyone else: only owners can list them). */
  agents: { id: string; name: string }[];
  /** An agent's name when known, else its id. */
  nameOf: (id: string | null | undefined) => string;
};

const NONE: Directory = { agents: [], nameOf: (id) => id ?? "" };

/**
 * The API shows people by agent id. Owners can list the candidates (the same list sharing uses), which names them;
 * for other roles the id is shown as it is.
 */
export function useDirectory(agent: string | null, database: Database | null): Directory {
  const databaseId = database?.role === "owner" && database.storage === "ready" ? database.id : null;
  const [loaded] = useLoad(agent && databaseId ? `${agent}:${databaseId}` : null, () => (agent && databaseId ? databaseApi.candidates(agent, databaseId) : Promise.reject(new Error("No database"))));
  return useMemo(() => {
    if (loaded.status !== "ready") return NONE;
    const agents = loaded.data.agents.map((a) => ({ id: a.id, name: a.name }));
    const names = new Map(agents.map((a) => [a.id, a.name]));
    return { agents, nameOf: (id) => (id ? (names.get(id) ?? id) : "") };
  }, [loaded]);
}
