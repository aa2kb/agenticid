import { useRouter } from "@void/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/console/console-shell";
import { EmptyState } from "@/components/console/empty-state";
import {
  EventCalendar,
  useEventCalendarView,
} from "@/components/reui/event-calendar/event-calendar";
import { EventCalendarContent } from "@/components/reui/event-calendar/event-calendar-content";
import {
  EventCalendarNav,
  EventCalendarNavNext,
  EventCalendarNavPrev,
  EventCalendarNavToday,
  EventCalendarTitle,
} from "@/components/reui/event-calendar/event-calendar-nav";
import type {
  CalendarView,
  EventCalendarProposedUpdate,
  EventCalendarOccurrence,
  EventCalendarSlotInfo,
  EventCalendarRangeInfo,
} from "@/components/reui/event-calendar/event-calendar-types";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { tasksHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { calendarApi, planningErrorText } from "@/lib/planning/api";
import {
  type CalendarData,
  deadlineToCalendar,
  eventToCalendar,
} from "@/lib/planning/calendar-events";
import {
  blankForm,
  type EventForm,
  formFromEvent,
} from "@/lib/planning/event-form";
import { dayOf, isoLocal, OFFSET_LABEL, TIME_ZONE } from "@/lib/planning/time";
import type {
  CalendarEventRecord,
  EventChange,
  TaskDeadline,
} from "@/lib/planning/types";
import { CalendarIcon as CalendarDotsIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { rememberAddress } from "@/lib/planning/address";
import { AgentPicker } from "./agent-picker";
import {
  DeleteEventDialog,
  EventDialog,
  InvitationDialog,
} from "./event-dialog";

type Props = {
  console: Console;
  agent: string | null;
  canWrite: boolean;
  deadlines: boolean;
};

const VIEWS: { view: CalendarView; label: string }[] = [
  { view: "month", label: "Month" },
  { view: "week", label: "Week" },
  { view: "day", label: "Day" },
  { view: "agenda", label: "Agenda" },
];

/** Month, Week, Day and Agenda as one stock toggle group. */
function ViewToggle() {
  const { view, setView } = useEventCalendarView();
  return (
    <ToggleGroup
      aria-label="Calendar view"
      variant="outline"
      size="sm"
      spacing={0}
      value={[view]}
      onValueChange={(value) => {
        const next = VIEWS.find((v) => v.view === value[0]);
        if (next) setView(next.view);
      }}
    >
      {VIEWS.map(({ view: v, label }) => (
        <ToggleGroupItem key={v} value={v}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

type Range = { from: string; to: string; dayFrom: string; dayTo: string };
type Dialog =
  | { kind: "new"; initial: EventForm }
  | { kind: "edit"; event: CalendarEventRecord }
  | { kind: "invite"; event: CalendarEventRecord }
  | null;

function Workspace({
  console,
  initialAgent,
  canWrite,
  initialDeadlines,
}: {
  console: Console;
  initialAgent: string;
  canWrite: boolean;
  initialDeadlines: boolean;
}) {
  const router = useRouter();
  const [agent, setAgent] = useState(initialAgent);
  const [range, setRange] = useState<Range | null>(null);
  const [loaded, setLoaded] = useState<{
    agent: string;
    events: CalendarEventRecord[];
  } | null>(null);
  const [deadlinesOn, setDeadlinesOn] = useState(initialDeadlines);
  const [due, setDue] = useState<{
    agent: string;
    items: TaskDeadline[];
  } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  // The dialog keeps its content while it fades out, so it is closed by this flag and not by clearing `dialog`.
  const [shown, setShown] = useState(false);
  const show = (next: Dialog) => {
    setDialog(next);
    setShown(true);
  };
  const hide = () => setShown(false);
  const [deleting, setDeleting] = useState<CalendarEventRecord | null>(null);

  useEffect(() => {
    if (!range) return;
    const controller = new AbortController();
    calendarApi
      .events(agent, { from: range.from, to: range.to }, controller.signal)
      .then(
        (events) => {
          if (controller.signal.aborted) return;
          setLoaded({ agent, events });
          setProblem(null);
        },
        (error: unknown) =>
          !controller.signal.aborted && setProblem(planningErrorText(error)),
      );
    return () => controller.abort();
  }, [agent, range, version]);

  useEffect(() => {
    if (!range || !deadlinesOn) return;
    const controller = new AbortController();
    calendarApi
      .deadlines(
        agent,
        { from: range.dayFrom, to: range.dayTo },
        controller.signal,
      )
      .then(
        (items) => !controller.signal.aborted && setDue({ agent, items }),
        (error: unknown) =>
          !controller.signal.aborted && setProblem(planningErrorText(error)),
      );
    return () => controller.abort();
  }, [agent, range, deadlinesOn, version]);

  const records = loaded?.agent === agent ? loaded.events : [];
  const deadlineItems = deadlinesOn && due?.agent === agent ? due.items : [];
  const events = useMemo(
    () => [
      ...records.map(eventToCalendar),
      ...deadlineItems.map(deadlineToCalendar),
    ],
    [records, deadlineItems],
  );
  const reload = () => setVersion((n) => n + 1);

  const changeAgent = (slug: string) => {
    if (slug === agent) return;
    setAgent(slug);
    setLoaded(null);
    setDue(null);
    setProblem(null);
    rememberAddress({ agent: slug });
  };
  const toggleDeadlines = (on: boolean) => {
    setDeadlinesOn(on);
    rememberAddress({ tasks: on ? "1" : null });
  };

  const onRange = (info: EventCalendarRangeInfo) =>
    setRange({
      from: isoLocal(info.range.start),
      to: isoLocal(info.range.end),
      dayFrom: dayOf(info.range.start),
      dayTo: dayOf(new Date(info.range.end.getTime() - 1)),
    });

  const openNew = (initial: EventForm) =>
    canWrite && show({ kind: "new", initial });
  const onSlot = (slot: EventCalendarSlotInfo) =>
    openNew(
      blankForm(slot.date, {
        allDay: slot.allDay && slot.view !== "month",
        end: slot.end ?? null,
        today: new Date(),
      }),
    );

  const onClick = (occurrence: EventCalendarOccurrence<CalendarData>) => {
    const data = occurrence.event.data;
    if (!data) return;
    if (data.kind === "deadline")
      return void router.visit(
        tasksHref(console, {
          agent,
          list: data.deadline.list.id,
          task: data.deadline.taskId,
        }),
      );
    show(
      data.record.can.edit && canWrite
        ? { kind: "edit", event: data.record }
        : { kind: "invite", event: data.record },
    );
  };

  /** A drag or resize on the grid: the same edit as the form, sent as a change of times. The grid shows it at once and goes back if it is refused. */
  const onUpdate = ({
    event,
    start,
    end,
    allDay,
  }: EventCalendarProposedUpdate<CalendarData>) => {
    const data = event.data;
    if (data?.kind !== "event" || !canWrite) return false;
    const change: EventChange = allDay
      ? {
          allDay: true,
          start: dayOf(start),
          end: dayOf(new Date(end.getTime() - 1)),
        }
      : { allDay: false, start: isoLocal(start), end: isoLocal(end) };
    const before = data.record;
    const guessed: CalendarEventRecord = {
      ...before,
      allDay,
      start: change.start!,
      end: change.end!,
    };
    setLoaded((l) =>
      l
        ? {
            ...l,
            events: l.events.map((e) => (e.id === before.id ? guessed : e)),
          }
        : l,
    );
    calendarApi.update(agent, before.id, change).then(
      (saved) => {
        setLoaded((l) =>
          l
            ? {
                ...l,
                events: l.events.map((e) => (e.id === saved.id ? saved : e)),
              }
            : l,
        );
        toast.success(`Moved ${saved.title}`);
      },
      (error: unknown) => {
        setLoaded((l) =>
          l
            ? {
                ...l,
                events: l.events.map((e) => (e.id === before.id ? before : e)),
              }
            : l,
        );
        toast.error(planningErrorText(error));
      },
    );
  };

  const removeEvent = async (event: CalendarEventRecord) => {
    const result = await calendarApi.remove(agent, event.id);
    hide();
    reload();
    toast.success(
      result.occurrencesRemoved
        ? `Deleted ${event.title} and all its occurrences`
        : `Deleted ${event.title}`,
    );
  };

  const agentName = console.agents.find((a) => a.slug === agent)?.name ?? agent;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl leading-6 font-semibold tracking-tight">
            Personal calendar
          </h1>
          <p className="text-xs text-muted-foreground">
            {agentName} · Dubai time ({OFFSET_LABEL})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="calendar-deadlines"
            checked={deadlinesOn}
            onCheckedChange={(checked) => toggleDeadlines(checked === true)}
          />
          <Label htmlFor="calendar-deadlines">Show my task deadlines</Label>
        </div>
        <AgentPicker
          agents={console.agents}
          agent={agent}
          onAgent={changeAgent}
          label="View calendar of"
        />
        {canWrite && (
          <Button
            onClick={() => openNew(blankForm(null, { today: new Date() }))}
          >
            <PlusIcon data-icon="inline-start" />
            New event
          </Button>
        )}
      </div>
      {problem && (
        <div className="px-4 pb-3">
          <Alert variant="destructive">
            <AlertTitle>Couldn't load the calendar</AlertTitle>
            <AlertDescription>{problem}</AlertDescription>
            <AlertAction>
              <Button variant="outline" size="sm" onClick={reload}>
                Try again
              </Button>
            </AlertAction>
          </Alert>
        </div>
      )}
      <EventCalendar<CalendarData>
        className="min-h-0 flex-1 border-t"
        events={events}
        defaultView="month"
        views={VIEWS.map((v) => v.view)}
        timeZone={TIME_ZONE}
        weekStartsOn={1}
        loading={range !== null && loaded === null && !problem}
        interactions={{ drag: canWrite, resize: canWrite, selectSlot: false }}
        onRangeChange={onRange}
        onSlotClick={onSlot}
        onEventClick={onClick}
        onEventUpdate={onUpdate}
      >
        <EventCalendarNav>
          <EventCalendarNavToday />
          <div className="flex items-center">
            <EventCalendarNavPrev />
            <EventCalendarNavNext />
          </div>
          <EventCalendarTitle className="ms-3" />
          <div className="grow" />
          <ViewToggle />
        </EventCalendarNav>
        <EventCalendarContent />
      </EventCalendar>
      <EventDialog
        open={shown && (dialog?.kind === "new" || dialog?.kind === "edit")}
        onOpenChange={(open) => !open && hide()}
        agent={agent}
        event={dialog?.kind === "edit" ? dialog.event : null}
        initial={
          dialog?.kind === "new"
            ? dialog.initial
            : dialog?.kind === "edit"
              ? formFromEvent(dialog.event)
              : blankForm(null, { today: new Date(0) })
        }
        onSaved={(saved) => {
          reload();
          toast.success(
            dialog?.kind === "edit"
              ? `Saved ${saved.title}`
              : `Created ${saved.title}`,
          );
        }}
        onDelete={() => {
          if (dialog?.kind === "edit") setDeleting(dialog.event);
        }}
      />
      <InvitationDialog
        event={shown && dialog?.kind === "invite" ? dialog.event : null}
        agent={agent}
        onOpenChange={(open) => !open && hide()}
        onAnswered={(saved) => {
          reload();
          toast.success(`Answered ${saved.title}`);
        }}
      />
      <DeleteEventDialog
        event={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={removeEvent}
      />
    </div>
  );
}

export function CalendarScreen({ console, agent, canWrite, deadlines }: Props) {
  return (
    <ConsoleShell console={console} section="Calendar" fill>
      {agent ? (
        <Workspace
          key="calendar"
          console={console}
          initialAgent={agent}
          canWrite={canWrite}
          initialDeadlines={deadlines}
        />
      ) : (
        <EmptyState
          Icon={CalendarDotsIcon}
          title="Add an agent to see its calendar"
        />
      )}
    </ConsoleShell>
  );
}
