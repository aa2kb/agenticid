import { useEffect, useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { atLeast, databaseApi, errorText } from "@/lib/databases/api";
import { LIMITS, type FieldDef } from "@/lib/databases/fields";
import type { DatabaseRole, Timeline, TimelineEntry, TimelineFilter } from "@/lib/databases/types";
import type { Directory } from "./directory";
import { Failure } from "./states";
import { useLoad } from "./use-load";
import { actionLabel, describeChange, formatWhen } from "./values";

type Props = {
  agent: string;
  databaseId: string;
  table: string;
  rowId: string;
  role: DatabaseRole;
  fields: FieldDef[];
  directory: Directory;
  /** Activity only: the discussion is shown by the item's own comments (src/components/items), so no comment box or filter here. */
  activityOnly?: boolean;
};

const TABS: { value: TimelineFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "comments", label: "Comments" },
  { value: "activity", label: "Activity" },
];

type CommentEntry = Extract<TimelineEntry, { kind: "comment" }>;

function CommentItem({
  entry,
  mine,
  canEdit,
  canRemove,
  directory,
  onEdit,
  onRemove,
  busy,
}: {
  entry: CommentEntry;
  mine: boolean;
  canEdit: boolean;
  canRemove: boolean;
  directory: Directory;
  onEdit: (body: string) => Promise<boolean>;
  onRemove: () => void;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(entry.body);
  const author = directory.nameOf(entry.author);
  return (
    <div role="listitem" className="grid gap-1.5 py-2">
      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{author}</span>
        {mine && (
          <Badge variant="secondary" size="sm">
            You
          </Badge>
        )}
        <span>{formatWhen(entry.createdAt)}</span>
        {entry.editedAt !== null && <span>edited</span>}
      </div>
      {editing ? (
        <div className="grid gap-2">
          <Textarea aria-label="Edit comment" value={text} onChange={(event) => setText(event.target.value)} maxLength={LIMITS.commentMax} rows={3} />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy || !text.trim()}
              onClick={() => {
                void onEdit(text.trim()).then((ok) => ok && setEditing(false));
              }}
            >
              Save comment
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setText(entry.body);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-wrap">{entry.body}</p>
      )}
      {!editing && (canEdit || canRemove) && (
        <div className="flex gap-1">
          {canEdit && (
            <Button size="xs" variant="ghost" disabled={busy} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {canRemove && (
            <Button size="xs" variant="ghost" disabled={busy} onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Pages after the first, for one filter: appended in the API's order (oldest first), each with the counts it reported. */
type More = { key: string; entries: TimelineEntry[]; next: string | null; counts: Timeline["counts"] | null; loading: boolean; error: string | null };

/** The record's shared timeline: comments and activity in one list, oldest first as the API returns them, with the counts it reports and "Load more entries" for the pages after the first. */
export function RowTimeline({ agent, databaseId, table, rowId, role, fields, directory, activityOnly }: Props) {
  const [filter, setFilter] = useState<TimelineFilter>(activityOnly ? "activity" : "all");
  const [data, reloadFirst] = useLoad<Timeline>(`${agent}:${databaseId}:${table}:${rowId}:${filter}`, (signal) => databaseApi.timeline(agent, databaseId, table, rowId, filter, undefined, signal));
  // After a change the list is read again from the first page.
  const reload = () => {
    setMore(null);
    reloadFirst();
  };
  // Changing the filter (or the record) starts again from the first page: the extra pages carry the key they belong to.
  const key = `${agent}:${databaseId}:${table}:${rowId}:${filter}`;
  const [more, setMore] = useState<More | null>(null);
  const current = more && more.key === key ? more : null;
  useEffect(() => {
    setMore(null);
  }, [key]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The API names authors by agent id and does not say which one is us; our own id is learned from our first comment.
  const [me, setMe] = useState<string | null>(null);
  const canComment = atLeast(role, "commenter");
  const owner = role === "owner";

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
      return true;
    } catch (caught) {
      setError(errorText(caught));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = () =>
    run(async () => {
      const comment = await databaseApi.addComment(agent, databaseId, table, rowId, draft.trim());
      setMe(comment.author);
      setDraft("");
    });

  const counts = data.status === "ready" ? (current?.counts ?? data.data.counts) : null;
  const entries = data.status === "ready" ? [...data.data.entries, ...(current?.entries ?? [])] : [];
  const next = data.status === "ready" ? (current ? current.next : data.data.next) : null;

  const loadMore = async () => {
    if (data.status !== "ready" || next === null) return;
    const at = key;
    const after = next;
    const base: More = current ?? { key, entries: [], next, counts: null, loading: false, error: null };
    setMore({ ...base, loading: true, error: null });
    try {
      const page = await databaseApi.timeline(agent, databaseId, table, rowId, filter, after);
      setMore((now) => {
        const held = now && now.key === at ? now : base;
        return { key: at, entries: [...held.entries, ...page.entries], next: page.next, counts: page.counts, loading: false, error: null };
      });
    } catch (caught) {
      setMore((now) => (now && now.key === at ? { ...now, loading: false, error: errorText(caught) } : now));
    }
  };

  return (
    <section className="grid gap-3" aria-label={activityOnly ? "Activity" : "Comments and activity"}>
      {activityOnly && <h3 className="text-sm font-medium">Activity</h3>}
      {!activityOnly && (
      <Tabs value={filter} onValueChange={(value) => setFilter(value as TimelineFilter)}>
        <TabsList aria-label="Show">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
              {counts && <span className="ml-1 text-xs text-muted-foreground">{counts[tab.value]}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      )}

      {activityOnly ? null : canComment ? (
        <div className="grid gap-2">
          <Textarea aria-label="Add a comment" placeholder="Add a comment" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={LIMITS.commentMax} rows={2} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {draft.length} / {LIMITS.commentMax}
            </span>
            <Button size="sm" disabled={busy || !draft.trim()} onClick={() => void add()}>
              Add comment
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Viewers can read comments. Commenters, editors and owners can add them.</p>
      )}
      <Failure message={error} />

      <div aria-live="polite" aria-busy={data.status === "loading"}>
        {data.status === "loading" && (
          <div className="grid gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}
        {data.status === "error" && (
          <div className="grid gap-2">
            <Failure message={data.message} />
            <div>
              <Button variant="outline" size="sm" onClick={reload}>
                Try again
              </Button>
            </div>
          </div>
        )}
        {data.status === "ready" && entries.length === 0 && <p className="text-sm text-muted-foreground">{filter === "comments" ? "No comments yet." : filter === "activity" ? "No activity yet." : "Nothing has happened here yet."}</p>}
        {data.status === "ready" && entries.length > 0 && (
          <div role="list" className="grid">
            {entries.map((entry) =>
              entry.kind === "comment" ? (
                <CommentItem
                  key={entry.id}
                  entry={entry}
                  mine={me === entry.author}
                  // Until our id is known, the buttons show for everyone with comment access; the server refuses someone else's.
                  canEdit={canComment && (me === null || me === entry.author)}
                  canRemove={canComment && (owner || me === null || me === entry.author)}
                  directory={directory}
                  busy={busy}
                  onEdit={(body) => run(async () => void (await databaseApi.editComment(agent, databaseId, entry.id, body)))}
                  onRemove={() => void run(async () => void (await databaseApi.removeComment(agent, databaseId, entry.id)))}
                />
              ) : (
                <div role="listitem" key={entry.id} className="grid gap-0.5 py-2">
                  <p className="text-sm">
                    <span className="font-medium">{directory.nameOf(entry.actor)}</span> <span className="text-muted-foreground">{actionLabel(entry.action).toLowerCase()}</span>
                  </p>
                  {entry.changes.map((change, index) => (
                    <p key={index} className="text-xs text-muted-foreground">
                      {describeChange(fields, change)}
                    </p>
                  ))}
                  <p className="text-xs text-muted-foreground">{formatWhen(entry.createdAt)}</p>
                </div>
              ),
            )}
          </div>
        )}
        {data.status === "ready" && next !== null && (
          <div className="grid gap-2 pt-2">
            <Failure message={current?.error ?? null} />
            <div>
              <Button variant="outline" size="sm" disabled={current?.loading} aria-busy={current?.loading} onClick={() => void loadMore()}>
                {current?.loading ? "Loading…" : current?.error ? "Try again" : "Load more entries"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
