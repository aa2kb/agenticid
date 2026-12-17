import { ItemPanel } from "@/components/console/item-panel";
import { Link } from "@void/react";
import { useLoad } from "@/components/drive/use-load";
import { Badge } from "@/components/reui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { agentsHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { teamsApi, type Profile } from "@/lib/teams/api";
import { ROLE_LABEL } from "@/lib/teams/view";
import { InvitationList } from "./invitation-list";

/** The teams an agent is in, and the invitations waiting for its answer. */
export function AgentTeams({ console, slug, teams, refresh, onChanged }: { console: Console; slug: string; teams: Profile["teams"]; refresh: number; onChanged: () => void }) {
  const [invites, reload] = useLoad(`invites|${slug}|${refresh}`, (signal) => teamsApi.invitations("incoming", slug, signal));
  const waiting = invites.status === "ready" ? invites.data.invitations : [];
  return (
    <div className="flex flex-col gap-4">
      {invites.status === "loading" && <Skeleton className="h-12" />}
      {waiting.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Invitations waiting</h3>
          <InvitationList
            invitations={waiting}
            lead="team"
            agent={slug}
            onChanged={() => {
              reload();
              onChanged();
            }}
          />
        </div>
      )}
      <ItemPanel>
        {teams.map((team) => (
          <Item key={team.id} size="sm">
            <ItemContent>
              <ItemTitle>
                {team.name}
                <Badge variant="secondary">{ROLE_LABEL[team.role]}</Badge>
                {team.automatic && <Badge variant="outline">Automatic</Badge>}
                {team.status === "archived" && <Badge variant="warning-light">Archived</Badge>}
              </ItemTitle>
              <ItemDescription>{team.kind === "all_agents" ? "Every active agent is in this team." : "Custom team"}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Link href={`${agentsHref(console)}?team=${encodeURIComponent(team.id)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open team
              </Link>
            </ItemActions>
          </Item>
        ))}
      </ItemPanel>
    </div>
  );
}
