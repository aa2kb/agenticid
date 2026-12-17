import { useEffect, useMemo, useState } from "react";
import { ConsoleShell } from "@/components/console/console-shell";
import { useLoad } from "@/components/drive/use-load";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AgentCreation, AgentEntry, Console } from "@/lib/console/types";
import { teamsApi, type Team } from "@/lib/teams/api";
import { PlusIcon } from "@/components/icons";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import { TeamFormDialog } from "./team-dialogs";
import { TeamPane } from "./team-pane";
import type { View } from "./team-members";

export type DirectoryQuery = { team: string | null; view: View; q: string };
type Props = { console: Console; agents: AgentEntry[]; creation: AgentCreation | null; initial: DirectoryQuery };

/** All Agents first, then the rest by name. */
const ordered = (teams: Team[]) => [...teams].sort((a, b) => Number(b.kind === "all_agents") - Number(a.kind === "all_agents") || a.name.localeCompare(b.name));

/** The address bar follows the choices (team, view, member search), so a link opens the same place. */
function remember(query: DirectoryQuery) {
  const params = new URLSearchParams();
  if (query.team) params.set("team", query.team);
  if (query.view !== "cards") params.set("view", query.view);
  if (query.q) params.set("q", query.q);
  const text = params.toString();
  window.history.replaceState(null, "", text ? `?${text}` : window.location.pathname);
}

/** Teams on the left, the chosen team on the right: members as Cards or a List, invitations, activity and settings. */
export function TeamsScreen({ console, agents, creation, initial }: Props) {
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState(0);
  const [state, reload] = useLoad(`teams|${search}|${archived}|${version}`, (signal) => teamsApi.teams({ q: search, status: archived ? "all" : "active" }, signal));

  const searching = search !== "";
  const teams = useMemo(() => (state.status === "ready" ? ordered(state.data.teams) : []), [state]);
  const team = teams.find((t) => t.id === query.team) ?? teams[0] ?? null;
  const options = useMemo(() => agents.filter((a) => a.status !== "deactivated").map((a) => ({ slug: a.slug, name: a.name })), [agents]);

  useEffect(() => {
    if (state.status === "ready") remember({ ...query, team: team && !team.default ? team.id : null });
  }, [query, team?.id, state.status]);

  const choose = (id: string) => setQuery((q) => ({ ...q, team: id, q: "" }));

  return (
    <ConsoleShell console={console} section="Agents">
      <div className="grid min-w-0 gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-3" aria-label="Team directory">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">Team directory</h2>
            <Button variant="outline" size="sm" onClick={() => setCreating(true)} disabled={!creation?.allowed}>
              <PlusIcon />
              New team
            </Button>
          </div>
          <Input type="search" placeholder="Search teams" aria-label="Search teams" value={search} onChange={(e) => setSearch(e.target.value)} />
          {state.status === "loading" && <Skeleton className="h-24" />}
          {state.status === "error" && (
            <Alert variant="destructive">
              <AlertDescription>
                {state.message}{" "}
                <Button variant="link" size="sm" onClick={reload}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <nav className="flex flex-col gap-1" aria-label="Teams">
            {teams.map((t) => (
              <Button key={t.id} variant={team?.id === t.id ? "secondary" : "ghost"} className="w-full justify-start" aria-current={team?.id === t.id ? "page" : undefined} onClick={() => choose(t.id)}>
                <UsersIcon />
                <span className="min-w-0 flex-1 truncate text-left">{t.name}</span>
                {t.default && <Badge variant="outline">Default</Badge>}
                {t.automatic && !t.default && <Badge variant="secondary">Automatic</Badge>}
                {t.status === "archived" && <Badge variant="warning-light">Archived</Badge>}
              </Button>
            ))}
          </nav>
          <Button variant="link" size="sm" className="self-start" aria-pressed={archived} onClick={() => setArchived((v) => !v)}>
            {archived ? "Hide archived teams" : "Show archived teams"}
          </Button>
        </aside>
        <section className="min-w-0" aria-label="Team">
          {team ? (
            <TeamPane
              key={team.id}
              console={console}
              team={team}
              creation={creation}
              agents={options}
              view={query.view}
              onView={(view) => setQuery((q) => ({ ...q, view }))}
              q={query.q}
              onSearch={(q) => setQuery((current) => ({ ...current, q }))}
              onChanged={(saved) => {
                setVersion((n) => n + 1);
                if (saved) setQuery((q) => ({ ...q, team: saved.id }));
              }}
            />
          ) : (
            state.status === "ready" &&
            (searching ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No team matches</EmptyTitle>
                  <EmptyDescription>Nothing matches “{search}”. Clear the search to see all teams.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                    Clear search
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No teams yet</EmptyTitle>
                  <EmptyDescription>Create a team to group agents who work together.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ))
          )}
        </section>
      </div>
      {creating && (
        <TeamFormDialog
          open
          onOpenChange={(open) => !open && setCreating(false)}
          agents={options}
          onDone={(created) => {
            setVersion((n) => n + 1);
            setQuery((q) => ({ ...q, team: created.id, q: "" }));
          }}
        />
      )}
    </ConsoleShell>
  );
}
