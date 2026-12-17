import { type Ref, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Item, ItemContent, ItemDescription } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { itemErrorText, itemsApi, type ItemComment } from "@/lib/items/api";
import { COMMENT_MAX } from "@/lib/items/refs";
import { shortDateTime } from "@/lib/teams/view";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";

type Sort = "newest" | "oldest";
type Thread = { top: ItemComment; replies: ItemComment[] };

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const sameDraft = (text: string) =>
  text.trim().length > 0 && text.length <= COMMENT_MAX;

function threadsOf(all: ItemComment[]): Thread[] {
  const tops = all.filter((c) => !c.parentId);
  const known = new Set(tops.map((c) => c.id));
  return tops.map((top) => ({
    top,
    replies: all.filter((c) => c.parentId === top.id && known.has(top.id)),
  }));
}

/** The text box: used for a new comment, a reply and an edit. */
function Composer({
  id,
  label,
  placeholder,
  initial = "",
  submitLabel,
  pending,
  onSubmit,
  onCancel,
  autoFocus,
}: {
  id: string;
  label: string;
  placeholder: string;
  initial?: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (text: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(initial);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (sameDraft(text) && !pending) onSubmit(text.trim());
      }}
    >
      <Label className="sr-only" htmlFor={`composer-${id}`}>
        {label}
      </Label>
      <Textarea
        id={`composer-${id}`}
        value={text}
        rows={2}
        maxLength={COMMENT_MAX}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.metaKey || event.ctrlKey) &&
            sameDraft(text) &&
            !pending
          ) {
            event.preventDefault();
            onSubmit(text.trim());
          }
        }}
      />
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!sameDraft(text) || pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function CommentRow({
  comment,
  small,
  onReply,
  onEdit,
  onRemove,
  replyOpen,
  editing,
  children,
}: {
  comment: ItemComment;
  small?: boolean;
  onReply?: () => void;
  onEdit: () => void;
  onRemove: () => void;
  replyOpen?: boolean;
  editing: boolean;
  children?: React.ReactNode;
}) {
  if (comment.removed)
    return (
      <p
        className="text-sm text-muted-foreground italic"
        data-testid="removed-comment"
      >
        This comment was removed.
      </p>
    );
  return (
    <div className="flex min-w-0 gap-3">
      <Avatar size={small ? "sm" : "default"} aria-hidden>
        <AvatarFallback>{initials(comment.author.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span className="truncate text-sm font-medium">
              {comment.author.name}
            </span>
            <span className="text-xs text-muted-foreground">
              {comment.author.type === "agent" ? "Agent" : "Person"}
            </span>
            <time
              className="text-xs text-muted-foreground"
              dateTime={comment.createdAt}
            >
              {shortDateTime(comment.createdAt)}
            </time>
            {comment.editedAt && (
              <span className="text-xs text-muted-foreground">edited</span>
            )}
          </div>
          {(comment.can.edit || comment.can.remove) && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`More actions on ${comment.author.name}'s comment`}
                  />
                }
              >
                <DotsHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {comment.can.edit && (
                  <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
                )}
                {comment.can.remove && (
                  <DropdownMenuItem variant="destructive" onClick={onRemove}>
                    Remove
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {editing ? null : (
          <p className="mt-1 text-sm break-words whitespace-pre-wrap text-foreground/80">
            {comment.body}
          </p>
        )}
        {!editing && onReply && (
          <div className="mt-2">
            <Button
              variant="outline"
              size="xs"
              aria-expanded={replyOpen}
              onClick={onReply}
            >
              Reply
            </Button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * The discussion of one item, laid out as React Bits Pro Comments 1 (src/components/blocks/comments-1.tsx is the installed
 * reference): count and sort, threads with replies, one box to write. The same list shows in the full page and in the
 * quick view because both read it from the item's API.
 */
export function ItemComments({
  ref,
  itemRef,
  agent,
  canComment: pageCanComment,
}: {
  ref?: Ref<HTMLElement>;
  itemRef: string;
  agent: string | null;
  canComment?: boolean;
}) {
  const [comments, setComments] = useState<ItemComment[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [mayWrite, setMayWrite] = useState(pageCanComment ?? true);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sort, setSort] = useState<Sort>("oldest");
  const [pending, setPending] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ItemComment | null>(null);
  const [version, setVersion] = useState(0);

  // Keep the current comments on screen while a change reloads the list; only
  // a different item starts from an empty list.
  const shown = useRef(`${itemRef}|${agent ?? ""}`);
  useEffect(() => {
    const stop = new AbortController();
    const key = `${itemRef}|${agent ?? ""}`;
    if (shown.current !== key) {
      shown.current = key;
      setComments(null);
      setEditing(null);
      setReplyTo(null);
    }
    setError(null);
    itemsApi.comments(itemRef, agent, null, stop.signal).then(
      (page) => {
        setComments(page.comments);
        setNext(page.next);
        setMayWrite(page.access.comment);
      },
      (failure: unknown) =>
        !stop.signal.aborted && setError(itemErrorText(failure)),
    );
    return () => stop.abort();
  }, [itemRef, agent, version]);

  const more = async () => {
    if (!next) return;
    setLoadingMore(true);
    try {
      const page = await itemsApi.comments(itemRef, agent, next);
      setComments((current) => [...(current ?? []), ...page.comments]);
      setNext(page.next);
    } catch (failure) {
      setError(itemErrorText(failure));
    } finally {
      setLoadingMore(false);
    }
  };

  const run = useCallback(
    async (action: () => Promise<unknown>, done: string) => {
      setPending(true);
      try {
        await action();
        setReplyTo(null);
        setEditing(null);
        setVersion((n) => n + 1);
        toast.success(done);
        return true;
      } catch (failure) {
        toast.error(itemErrorText(failure));
        return false;
      } finally {
        setPending(false);
      }
    },
    [],
  );

  const threads = useMemo(() => {
    const list = threadsOf(comments ?? []);
    return sort === "oldest" ? list : [...list].reverse();
  }, [comments, sort]);
  const people = useMemo(
    () =>
      new Set(
        (comments ?? [])
          .filter((c) => !c.removed)
          .map((c) => `${c.author.type}:${c.author.id}`),
      ).size,
    [comments],
  );
  const total = (comments ?? []).filter((c) => !c.removed).length;

  return (
    <section
      ref={ref}
      tabIndex={ref ? -1 : undefined}
      aria-labelledby="comments-title"
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="comments-title"
            className="text-base font-medium tracking-tight"
          >
            Comments
          </h2>
          <p
            className="mt-0.5 flex gap-3 text-sm text-muted-foreground"
            aria-live="polite"
          >
            <span>{total === 1 ? "1 comment" : `${total} comments`}</span>
            <span>
              {people === 1 ? "1 participant" : `${people} participants`}
            </span>
          </p>
        </div>
        <ToggleGroup
          variant="outline"
          size="sm"
          aria-label="Sort comments"
          value={[sort]}
          onValueChange={(value) => value[0] && setSort(value[0] as Sort)}
        >
          <ToggleGroupItem value="newest">Newest</ToggleGroupItem>
          <ToggleGroupItem value="oldest">Oldest</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!comments && !error && <Skeleton className="h-24" />}
      {comments && threads.length === 0 && (
        <Item variant="muted">
          <ItemContent>
            <ItemDescription>
              No comments yet. Start the discussion below.
            </ItemDescription>
          </ItemContent>
        </Item>
      )}
      {threads.length > 0 && (
        <Card size="sm">
          <CardContent className="flex flex-col gap-3">
            {threads.map(({ top, replies }, index) => (
              <div key={top.id} className="flex flex-col gap-3">
                {index > 0 && <Separator />}
                <CommentRow
                  comment={top}
                  editing={editing === top.id}
                  replyOpen={replyTo === top.id}
                  onReply={
                    mayWrite
                      ? () => setReplyTo(replyTo === top.id ? null : top.id)
                      : undefined
                  }
                  onEdit={() => setEditing(top.id)}
                  onRemove={() => setRemoving(top)}
                >
                  {editing === top.id && (
                    <Composer
                      id={`edit-${top.id}`}
                      label="Edit your comment"
                      placeholder="Edit your comment"
                      initial={top.body}
                      submitLabel="Save"
                      pending={pending}
                      autoFocus
                      onCancel={() => setEditing(null)}
                      onSubmit={(text) =>
                        void run(
                          () => itemsApi.edit(top.id, itemRef, agent, text),
                          "Comment saved",
                        )
                      }
                    />
                  )}
                  {(replies.length > 0 || replyTo === top.id) && (
                    <div className="mt-3 flex flex-col gap-3">
                      {replies.map((reply) => (
                        <CommentRow
                          key={reply.id}
                          small
                          comment={reply}
                          editing={editing === reply.id}
                          onEdit={() => setEditing(reply.id)}
                          onRemove={() => setRemoving(reply)}
                        >
                          {editing === reply.id && (
                            <Composer
                              id={`edit-${reply.id}`}
                              label="Edit your reply"
                              placeholder="Edit your reply"
                              initial={reply.body}
                              submitLabel="Save"
                              pending={pending}
                              autoFocus
                              onCancel={() => setEditing(null)}
                              onSubmit={(text) =>
                                void run(
                                  () =>
                                    itemsApi.edit(
                                      reply.id,
                                      itemRef,
                                      agent,
                                      text,
                                    ),
                                  "Reply saved",
                                )
                              }
                            />
                          )}
                        </CommentRow>
                      ))}
                      {replyTo === top.id && (
                        <Composer
                          id={`reply-${top.id}`}
                          label="Write a reply"
                          placeholder="Write a reply"
                          submitLabel="Reply"
                          pending={pending}
                          autoFocus
                          onCancel={() => setReplyTo(null)}
                          onSubmit={(text) =>
                            void run(
                              () => itemsApi.add(itemRef, agent, text, top.id),
                              "Reply posted",
                            )
                          }
                        />
                      )}
                    </div>
                  )}
                </CommentRow>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {next && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={loadingMore}
          onClick={() => void more()}
        >
          {loadingMore ? "Loading…" : "Load more"}
        </Button>
      )}

      {mayWrite ? (
        <Card size="sm">
          <CardContent>
            <Composer
              key={version}
              id="new-comment"
              label="Write a comment"
              placeholder="Write a comment"
              submitLabel="Comment"
              pending={pending}
              onSubmit={(text) =>
                void run(
                  () => itemsApi.add(itemRef, agent, text),
                  "Comment posted",
                )
              }
            />
          </CardContent>
        </Card>
      ) : (
        <Item variant="muted">
          <ItemContent>
            <ItemDescription>
              You can read this discussion but not add to it.
            </ItemDescription>
          </ItemContent>
        </Item>
      )}
      <p className="text-xs text-muted-foreground">
        Comments are visible to people with access.
      </p>

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => !open && !pending && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this comment?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.parentId
                ? "The reply is removed for everyone."
                : "The comment is removed for everyone. Replies stay."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep it</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                const target = removing;
                if (target)
                  void run(
                    () => itemsApi.remove(target.id, itemRef, agent),
                    "Comment removed",
                  ).then(() => setRemoving(null));
              }}
            >
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
