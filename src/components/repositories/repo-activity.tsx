import { useState } from "react";
import { useLoad } from "@/components/drive/use-load";
import { Failure, Loading, Problem } from "@/components/databases/states";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { type ApiRepo, errorText, type RepoEvent, repoApi } from "@/lib/repos/api";
import { shortDate } from "@/lib/teams/view";

/** Who created, shared and issued tokens for this repository. Token values are never part of it. */
export function RepoActivity({ repo }: { repo: ApiRepo }) {
  const [first, reload] = useLoad(repo.id, (signal) => repoApi.activity(repo.id, {}, signal));
  const [more, setMore] = useState<{ events: RepoEvent[]; next: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (first.status === "loading") return <Loading label="Loading the activity" />;
  if (first.status === "error") return <Problem title="Couldn't load the activity" message={first.message} retry={reload} />;
  const events = [...first.data.events, ...(more?.events ?? [])];
  const next = more ? more.next : first.data.next;

  const loadMore = async () => {
    setBusy(true);
    setError(null);
    try {
      const page = await repoApi.activity(repo.id, { cursor: next });
      setMore({ events: [...(more?.events ?? []), ...page.events], next: page.next });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  if (events.length === 0) return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  return (
    <div className="grid min-w-0 gap-3">
      <ItemGroup>
        {events.map((event) => (
          <Item key={event.id} variant="outline">
            <ItemContent>
              <ItemTitle>{event.title}</ItemTitle>
              <ItemDescription>{[event.actor.name, event.subject?.id === event.actor.id ? null : event.subject?.name, event.detail, shortDate(event.at)].filter(Boolean).join(" · ")}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <Failure message={error} />
      {next !== null && (
        <Button variant="outline" className="justify-self-start" disabled={busy} aria-busy={busy} onClick={() => void loadMore()}>
          {busy ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
