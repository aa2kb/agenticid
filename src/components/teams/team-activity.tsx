import { ItemPanel } from "@/components/console/item-panel";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { failureText, teamsApi, type Team, type TeamActivity } from "@/lib/teams/api";
import { humanAction, shortDateTime } from "@/lib/teams/view";

const who = (event: TeamActivity) => event.actor.name ?? (event.actor.type === "system" ? "System" : "Someone");

/** What happened in one team, newest first, a page at a time. */
export function TeamActivityList({ team, refresh }: { team: Team; refresh: number }) {
  const [events, setEvents] = useState<TeamActivity[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (cursor: string | null, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const page = await teamsApi.activity(team.id, { cursor, limit: 25 }, signal);
      if (signal?.aborted) return;
      setEvents((current) => (cursor ? [...(current ?? []), ...page.events] : page.events));
      setNext(page.next);
    } catch (failure) {
      if (!signal?.aborted) setError(failureText(failure));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const stop = new AbortController();
    setEvents(null);
    void load(null, stop.signal);
    return () => stop.abort();
  }, [team.id, refresh]);

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!events && !error && <Skeleton className="h-16" />}
      {events && events.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No activity yet</EmptyTitle>
            <EmptyDescription>Changes to this team show up here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {events && events.length > 0 && (
        <ItemPanel>
          {events.map((event) => (
            <Item key={event.id} size="sm">
              <ItemContent>
                <ItemTitle>{humanAction(event.action)}</ItemTitle>
                <ItemDescription>
                  {who(event)}
                  {event.subject?.name ? ` · ${event.subject.name}` : ""} · {shortDateTime(event.at)}
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemPanel>
      )}
      {next && (
        <Button variant="outline" size="sm" className="self-start" disabled={loading} onClick={() => void load(next)}>
          {loading ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
