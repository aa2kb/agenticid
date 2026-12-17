import { type FormEvent, type ReactNode, useState } from "react";
import { ItemLinkButton } from "@/components/items/item-link-button";
import { Badge } from "@/components/reui/badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { calendarApi, planningErrorText } from "@/lib/planning/api";
import {
  describeWhen,
  type EventForm,
  inputFromForm,
  parseGuests,
  REPEAT_LABELS,
} from "@/lib/planning/event-form";
import { OFFSET_LABEL } from "@/lib/planning/time";
import type {
  CalendarEventRecord,
  EventChange,
  Repeat,
  Response,
} from "@/lib/planning/types";

const REPEATS = (Object.keys(REPEAT_LABELS) as Repeat[]).map((value) => ({
  value,
  label: REPEAT_LABELS[value],
}));

/** The create and edit form. Mounted only while open, so the fields start fresh each time. */
function Form({
  agent,
  event,
  initial,
  onSaved,
  onDone,
  onDelete,
}: {
  agent: string;
  event: CalendarEventRecord | null;
  initial: EventForm;
  onSaved: (event: CalendarEventRecord) => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof EventForm>(key: K, value: EventForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const checked = inputFromForm(form);
    if (!checked.ok) return setError(checked.error);
    setPending(true);
    setError(null);
    try {
      let saved: CalendarEventRecord;
      if (event) {
        const change: EventChange = { ...checked.input };
        // Sending the same guests again is harmless, but an untouched list is simply left out.
        if (
          parseGuests(form.guests).join() === parseGuests(initial.guests).join()
        )
          delete change.guests;
        saved = await calendarApi.update(agent, event.id, change);
      } else saved = await calendarApi.create(agent, checked.input);
      onSaved(saved);
      onDone();
    } catch (caught) {
      setError(planningErrorText(caught));
      setPending(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
        <DialogDescription>
          Times are in Dubai time ({OFFSET_LABEL}).
        </DialogDescription>
      </DialogHeader>
      {event && (
        <div>
          <ItemLinkButton itemRef={`event/${event.id}`} agent={agent} />
        </div>
      )}
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="event-title">Title</Label>
          <Input
            id="event-title"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={200}
            autoFocus
            autoComplete="off"
            aria-invalid={
              error?.startsWith("Enter an event title") ? true : undefined
            }
          />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="event-all-day"
            checked={form.allDay}
            onCheckedChange={(checked) => set("allDay", checked === true)}
          />
          <Label htmlFor="event-all-day">All day</Label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="event-start-date">Start date</Label>
            <Input
              id="event-start-date"
              type="date"
              value={form.startDate}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </div>
          {!form.allDay && (
            <div className="grid gap-2">
              <Label htmlFor="event-start-time">Start time</Label>
              <Input
                id="event-start-time"
                type="time"
                value={form.startTime}
                onChange={(e) => set("startTime", e.target.value)}
              />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="event-end-date">End date</Label>
            <Input
              id="event-end-date"
              type="date"
              value={form.endDate}
              onChange={(e) => set("endDate", e.target.value)}
            />
          </div>
          {!form.allDay && (
            <div className="grid gap-2">
              <Label htmlFor="event-end-time">End time</Label>
              <Input
                id="event-end-time"
                type="time"
                value={form.endTime}
                onChange={(e) => set("endTime", e.target.value)}
              />
            </div>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="event-repeat">Repeat</Label>
          <Select
            items={REPEATS}
            value={form.repeat}
            onValueChange={(value) => set("repeat", value as Repeat)}
          >
            <SelectTrigger id="event-repeat" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPEATS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {event && form.repeat !== "none" && (
            <p className="text-xs text-muted-foreground">
              Changes apply to the whole series.
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="event-guests">Guest emails</Label>
          <Input
            id="event-guests"
            value={form.guests}
            onChange={(e) => set("guests", e.target.value)}
            placeholder="name@example.com, another@example.com"
            autoComplete="off"
          />
          <p className="text-xs text-muted-foreground">
            Agents in this workspace get the invitation in their calendar. Any
            other address gets an email invitation from this agent&apos;s
            address, with a link to answer. Changes and cancellations are
            emailed too.
          </p>
          {event && event.guests.length > 0 && <GuestStatus event={event} />}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="event-location">Location or meeting link</Label>
          <Input
            id="event-location"
            value={form.location}
            onChange={(e) => set("location", e.target.value)}
            maxLength={500}
            autoComplete="off"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="event-notes">Notes</Label>
          <Textarea
            id="event-notes"
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            maxLength={4000}
            rows={3}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          {event ? (
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              onClick={onDelete}
            >
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {pending ? "Saving…" : event ? "Save changes" : "Create event"}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </>
  );
}

export function EventDialog({
  open,
  onOpenChange,
  ...rest
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: string;
  event: CalendarEventRecord | null;
  initial: EventForm;
  onSaved: (event: CalendarEventRecord) => void;
  onDelete: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <Form {...rest} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** One labelled fact in the read-only event view. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Item size="sm">
      <ItemContent>
        <ItemDescription className="line-clamp-none">{label}</ItemDescription>
        <ItemTitle className="break-words whitespace-pre-wrap">
          {children}
        </ItemTitle>
      </ItemContent>
    </Item>
  );
}

const DELIVERY_NOTES = {
  agent: "In their calendar",
  emailed: "Invitation emailed",
  failed: "Email not sent. Save the event to try again",
  not_sent: "Not emailed yet",
} as const;

/** Who was invited, how, and what each guest answered (the organizer sees every guest; a guest never sees this form). */
function GuestStatus({ event }: { event: CalendarEventRecord }) {
  return (
    <ItemGroup>
      {event.guests.map((guest) => (
        <Item key={guest.email} size="xs" variant="outline">
          <ItemContent>
            <ItemTitle>{guest.agent?.name ?? guest.email}</ItemTitle>
            <ItemDescription>{DELIVERY_NOTES[guest.delivery]}</ItemDescription>
          </ItemContent>
          <Badge
            variant={
              guest.response === "accepted"
                ? "success-light"
                : guest.response === "declined"
                  ? "destructive-light"
                  : "warning-light"
            }
          >
            {guest.response === "needs_response"
              ? "No answer yet"
              : RESPONSE_LABELS[guest.response]}
          </Badge>
        </Item>
      ))}
    </ItemGroup>
  );
}

const RESPONSE_LABELS: Record<Response, string> = {
  needs_response: "Needs your answer",
  accepted: "Accepted",
  tentative: "Tentative",
  declined: "Declined",
};
const ANSWERS: {
  response: Exclude<Response, "needs_response">;
  label: string;
}[] = [
  { response: "declined", label: "Decline" },
  { response: "tentative", label: "Tentative" },
  { response: "accepted", label: "Accept" },
];

/** An event the agent was invited to (or any event it may not change): read-only, with the answer buttons for a guest. */
export function InvitationDialog({
  event,
  onOpenChange,
  agent,
  onAnswered,
}: {
  event: CalendarEventRecord | null;
  onOpenChange: (open: boolean) => void;
  agent: string;
  onAnswered: (event: CalendarEventRecord) => void;
}) {
  const [pending, setPending] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answer = async (response: Exclude<Response, "needs_response">) => {
    if (!event) return;
    setPending(response);
    setError(null);
    try {
      onAnswered(await calendarApi.respond(agent, event.id, response));
      onOpenChange(false);
    } catch (caught) {
      setError(planningErrorText(caught));
    } finally {
      setPending(null);
    }
  };
  return (
    <Dialog
      open={Boolean(event)}
      onOpenChange={(next) => {
        if (next) return;
        setError(null);
        onOpenChange(false);
      }}
    >
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
        {event && (
          <>
            <DialogHeader>
              <DialogTitle>{event.title}</DialogTitle>
              <DialogDescription>
                {event.role === "guest"
                  ? `Invitation from ${event.organizer?.name ?? "the organizer"}`
                  : "Event"}
              </DialogDescription>
            </DialogHeader>
            <div>
              <ItemLinkButton itemRef={`event/${event.id}`} agent={agent} />
            </div>
            <ItemGroup>
              <Fact label={`When (${OFFSET_LABEL})`}>
                {describeWhen(event)}
              </Fact>
              {event.repeat !== "none" && (
                <Fact label="Repeats">{REPEAT_LABELS[event.repeat]}</Fact>
              )}
              {event.location && (
                <Fact label="Location or meeting link">{event.location}</Fact>
              )}
              {event.notes && <Fact label="Notes">{event.notes}</Fact>}
              {event.response && (
                <Fact label="Your answer">
                  <Badge
                    variant={
                      event.response === "accepted"
                        ? "success-light"
                        : event.response === "declined"
                          ? "destructive-light"
                          : "warning-light"
                    }
                  >
                    {RESPONSE_LABELS[event.response]}
                  </Badge>
                </Fact>
              )}
            </ItemGroup>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {event.can.respond ? (
              <DialogFooter>
                {ANSWERS.map(({ response, label }) => (
                  <Button
                    key={response}
                    type="button"
                    variant={
                      event.response === response ? "default" : "outline"
                    }
                    disabled={pending !== null}
                    aria-busy={pending === response}
                    onClick={() => void answer(response)}
                  >
                    {label}
                  </Button>
                ))}
              </DialogFooter>
            ) : (
              <p className="text-xs text-muted-foreground">
                Only the organizer can change this event.
              </p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The delete confirmation: says what a repeating event takes with it. */
export function DeleteEventDialog({
  event,
  onOpenChange,
  onConfirm,
}: {
  event: CalendarEventRecord | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (event: CalendarEventRecord) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const repeats = event ? event.repeat !== "none" : false;
  const confirm = async () => {
    if (!event) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm(event);
      onOpenChange(false);
    } catch (caught) {
      setError(planningErrorText(caught));
    } finally {
      setPending(false);
    }
  };
  return (
    <AlertDialog open={Boolean(event)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {repeats
              ? "Delete this event and all its occurrences?"
              : "Delete this event?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {event && repeats
              ? `“${event.title}” repeats (${REPEAT_LABELS[event.repeat].toLowerCase()}). Deleting it removes the whole series, past and future, and it disappears from the guests' calendars.`
              : event && event.guests.length > 0
                ? `“${event.title}” is removed from the calendar, and from the guests' calendars.`
                : event
                  ? `“${event.title}” is removed from the calendar.`
                  : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            aria-busy={pending}
            onClick={() => void confirm()}
          >
            {pending ? "Deleting…" : "Confirm delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
