import { useState } from "react";
import { useLoad } from "@/components/drive/use-load";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { teamsApi, type Team } from "@/lib/teams/api";
import { InvitationList } from "./invitation-list";

type Props = { team: Team; refresh: number; onChanged: () => void };

/** Invitations sent for one team: the open ones, or all of them with how each ended. */
export function TeamInvitations({ team, refresh, onChanged }: Props) {
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [state, reload] = useLoad(`inv|${team.id}|${filter}|${refresh}`, (signal) => teamsApi.teamInvitations(team.id, filter, signal));
  const changed = () => {
    reload();
    onChanged();
  };
  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup variant="outline" value={[filter]} onValueChange={(next) => next[0] && setFilter(next[0] as "pending" | "all")} aria-label="Which invitations">
        <ToggleGroupItem value="pending">Pending</ToggleGroupItem>
        <ToggleGroupItem value="all">All</ToggleGroupItem>
      </ToggleGroup>
      {state.status === "loading" && <Skeleton className="h-16" />}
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
      {state.status === "ready" &&
        (state.data.invitations.length ? (
          <InvitationList invitations={state.data.invitations} lead="invitee" onChanged={changed} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{filter === "pending" ? "No pending invitations" : "No invitations yet"}</EmptyTitle>
              <EmptyDescription>Use Invite agent to ask an agent to join {team.name}.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ))}
    </div>
  );
}
