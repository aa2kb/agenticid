import { useRouter } from "@void/react";
import { useState } from "react";
import { NewAgent } from "@/components/console/new-agent";
import { Badge } from "@/components/reui/badge";
import { IconTile } from "@/components/reui/icon-tile";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AgentCreation, Console } from "@/lib/console/types";
import type { Team } from "@/lib/teams/api";
import { ROLE_LABEL } from "@/lib/teams/view";
import { UserPlusIcon as AddUserIcon } from "@/components/icons";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import type { AgentOption } from "./agent-picker";
import { InviteDialog } from "./team-dialogs";
import { TeamActivityList } from "./team-activity";
import { TeamInvitations } from "./team-invitations";
import { TeamMembers, type View } from "./team-members";
import { TeamSettings } from "./team-settings";

export type TabName = "members" | "invitations" | "activity" | "settings";

type Props = {
  console: Console;
  team: Team;
  creation: AgentCreation | null;
  agents: AgentOption[];
  view: View;
  onView: (view: View) => void;
  q: string;
  onSearch: (q: string) => void;
  /** The team or its members changed: the directory reads them again. */
  onChanged: (team?: Team) => void;
};

/** One team: who it is, what the viewer may do, and its Members, Invitations, Activity and Settings. */
export function TeamPane({ console, team, creation, agents, view, onView, q, onSearch, onChanged }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabName>("members");
  const [refresh, setRefresh] = useState(0);
  const [inviting, setInviting] = useState(false);
  const changed = (saved?: Team) => {
    setRefresh((n) => n + 1);
    onChanged(saved);
  };
  const active = team.status === "active";
  const tabs: TabName[] = ["members", ...(team.can.invite ? (["invitations"] as const) : []), ...(team.can.viewActivity ? (["activity"] as const) : []), "settings"];
  const current = tabs.includes(tab) ? tab : "members";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile size="lg">
            <UsersIcon />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl leading-6 font-semibold tracking-tight">{team.name}</h2>
              {team.default && <Badge variant="info-light">Default team</Badge>}
              {team.automatic && <Badge variant="secondary">Automatic</Badge>}
              {!active && <Badge variant="warning-light">Archived</Badge>}
              {team.role && <Badge variant="outline">{ROLE_LABEL[team.role]}</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">{team.description || "No description yet."}</p>
          </div>
        </div>
        {active && (
          <div className="flex flex-wrap items-center gap-2">
            {team.can.invite && !team.automatic && (
              <Button variant="outline" onClick={() => setInviting(true)}>
                <AddUserIcon />
                Invite agent
              </Button>
            )}
            {creation && <NewAgent creation={creation} label="Create agent" teamId={team.kind === "custom" ? team.id : null} afterAdd={() => { changed(); /* the owner and invite pickers read the agent list from the page */ return router.refresh(); }} />}
          </div>
        )}
      </div>
      <Tabs value={current} onValueChange={(next) => setTab(next as TabName)}>
        <TabsList>
          {tabs.map((name) => (
            <TabsTrigger key={name} value={name}>
              {name.charAt(0).toUpperCase() + name.slice(1)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="members" className="pt-2">
          <TeamMembers console={console} team={team} view={view} onView={onView} q={q} onSearch={onSearch} refresh={refresh} onChanged={() => changed()} />
        </TabsContent>
        {tabs.includes("invitations") && (
          <TabsContent value="invitations" className="pt-2">
            <TeamInvitations team={team} refresh={refresh} onChanged={() => changed()} />
          </TabsContent>
        )}
        {tabs.includes("activity") && (
          <TabsContent value="activity" className="pt-2">
            <TeamActivityList team={team} refresh={refresh} />
          </TabsContent>
        )}
        <TabsContent value="settings" className="pt-2">
          <TeamSettings team={team} agents={agents} onChanged={changed} />
        </TabsContent>
      </Tabs>
      {inviting && <InviteDialog open onOpenChange={(open) => !open && setInviting(false)} team={team} agents={agents} onDone={() => changed()} />}
    </div>
  );
}
