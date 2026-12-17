import { Link } from "@void/react";
import { useEffect, useState } from "react";
import { ItemPanel } from "@/components/console/item-panel";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { calendarHref, databasesHref, repositoryHref, tasksHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import {
  failureText,
  teamsApi,
  type ActivityEvent,
  type ActivityType,
} from "@/lib/teams/api";
import { itemPageHref } from "@/lib/items/api";
import { shortDateTime } from "@/lib/teams/view";

const TYPE_LABEL: Record<ActivityType, string> = {
  email: "Email",
  file: "Files",
  team: "Teams",
  calendar: "Calendar",
  tasks: "Tasks",
  database: "Databases",
  repo: "Repositories",
  comment: "Comments",
  search: "Searches",
  profile: "Profile",
};

const snippet = (event: ActivityEvent) =>
  typeof event.detail.snippet === "string"
    ? event.detail.snippet
    : typeof event.detail.excerpt === "string"
      ? event.detail.excerpt
      : "";

/** An agent's activity, newest first: everything, or one kind. Only what the viewer may see is listed (the API filters). */
function openLink(
  console: Console,
  slug: string,
  event: ActivityEvent,
): ReturnType<typeof calendarHref> | null {
  if (event.type === "calendar") return calendarHref(console, { agent: slug });
  // A comment opens the item it is on, at its own page (the link is checked again for the viewer there).
  if (event.type === "comment" && typeof event.detail.ref === "string") return itemPageHref(console.basePath, event.detail.ref) as ReturnType<typeof calendarHref>;
  if (event.type === "database") {
    const database = event.detail.database as { id?: string } | undefined;
    return databasesHref(console, { agent: slug, database: database?.id, table: typeof event.detail.table === "string" ? event.detail.table : null, row: typeof event.detail.rowId === "string" ? event.detail.rowId : null });
  }
  if (event.type === "repo") {
    const repository = event.detail.repository as { id?: string } | undefined;
    return repository?.id ? (repositoryHref(console, repository.id) as ReturnType<typeof calendarHref>) : null;
  }
  if (event.type !== "tasks") return null;
  const list = event.detail.list as { id?: string } | undefined;
  const task = event.detail.task as { id?: string } | undefined;
  return tasksHref(console, { agent: slug, list: list?.id, task: task?.id });
}

export function AgentActivity({
  console,
  slug,
  type,
  refresh,
}: {
  console: Console;
  slug: string;
  type: ActivityType | null;
  refresh: number;
}) {
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (cursor: string | null, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const page = await teamsApi.agentActivity(
        slug,
        { type, cursor, limit: 25 },
        signal,
      );
      if (signal?.aborted) return;
      setEvents((current) =>
        cursor ? [...(current ?? []), ...page.events] : page.events,
      );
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
  }, [slug, type, refresh]);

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
            <EmptyTitle>Nothing here yet</EmptyTitle>
            <EmptyDescription>
              {type
                ? `${TYPE_LABEL[type]} activity you can see shows up here.`
                : "Activity you can see shows up here."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {events && events.length > 0 && (
        <ItemPanel>
          {events.map((event) => {
            const href = openLink(console, slug, event);
            return (
              <Item key={event.id} size="sm">
                <ItemContent>
                  <ItemTitle>
                    <span className="truncate">{event.title}</span>
                    <Badge variant="secondary">{TYPE_LABEL[event.type]}</Badge>
                  </ItemTitle>
                  <ItemDescription>
                    {event.actor?.name ? `${event.actor.name} · ` : ""}
                    {shortDateTime(event.at)}
                    {snippet(event) ? ` · ${snippet(event)}` : ""}
                  </ItemDescription>
                </ItemContent>
                {href && (
                  <ItemActions>
                    <Link
                      href={href}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      Open
                    </Link>
                  </ItemActions>
                )}
              </Item>
            );
          })}
        </ItemPanel>
      )}
      {next && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={loading}
          onClick={() => void load(next)}
        >
          {loading ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
