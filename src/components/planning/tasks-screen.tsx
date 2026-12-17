import { useRouter } from "@void/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/console/console-shell";
import { EmptyState } from "@/components/console/empty-state";
import { type Columns, GridFrame } from "@/components/console/grid-frame";
import { useLoad } from "@/components/drive/use-load";
import { Badge } from "@/components/reui/badge";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { calendarHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { planningErrorText, tasksApi } from "@/lib/planning/api";
import {
  dueText,
  FILTER_LABELS,
  isOverdue,
  PRIORITY_LABELS,
  type StateFilter,
  STATUS_LABELS,
  todayInDubai,
  visibleTasks,
} from "@/lib/planning/task-format";
import type {
  TaskListRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/planning/types";
import { CalendarIcon as CalendarDotsIcon } from "@/components/icons";
import { CheckTickCircleIcon as CheckIcon } from "@/components/icons";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { SidebarMenuIcon as SquareBulletListIcon } from "@/components/icons";
import { rememberAddress } from "@/lib/planning/address";
import { AgentPicker } from "./agent-picker";
import { ConfirmDelete, ListDialog, TaskDialog } from "./task-dialogs";

type Props = {
  console: Console;
  agent: string | null;
  canWrite: boolean;
  list: string | null;
  task: string | null;
};

const PRIORITY_BADGE: Record<
  TaskPriority,
  "secondary" | "outline" | "warning-light" | "destructive-light"
> = {
  low: "secondary",
  normal: "outline",
  high: "warning-light",
  urgent: "destructive-light",
};
const STATUS_BADGE: Record<
  TaskStatus,
  "outline" | "info-light" | "success-light"
> = { todo: "outline", in_progress: "info-light", done: "success-light" };

const PriorityBadge = ({ priority }: { priority: TaskPriority }) => (
  <Badge variant={PRIORITY_BADGE[priority]}>{PRIORITY_LABELS[priority]}</Badge>
);
const StatusBadge = ({ status }: { status: TaskStatus }) => (
  <Badge variant={STATUS_BADGE[status]}>{STATUS_LABELS[status]}</Badge>
);

function AccessBadge({ list }: { list: TaskListRecord }) {
  return (
    <Badge variant={list.access === "personal" ? "outline" : "info-light"}>
      {list.access === "personal" ? "Personal" : "Shared"}
    </Badge>
  );
}

function Problem({
  title,
  message,
  retry,
}: {
  title: string;
  message: string;
  retry: () => void;
}) {
  return (
    <div className="p-3 sm:p-4">
      <Alert variant="destructive">
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}

function Notice({
  Icon,
  title,
  description,
}: {
  Icon: typeof CheckIcon;
  title: string;
  description: string;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The lists of the agent, one per row, with how many tasks are still open. */
function ListNav({
  lists,
  current,
  onSelect,
  onNew,
}: {
  lists: TaskListRecord[];
  current: string | null;
  onSelect: (id: string) => void;
  onNew: (() => void) | null;
}) {
  return (
    <nav
      aria-label="Task lists"
      className="flex h-full w-64 shrink-0 flex-col gap-1 p-3"
    >
      <div className="flex items-center justify-between pb-1">
        <h2 className="text-sm font-medium">Lists</h2>
        {onNew && (
          <Button variant="ghost" size="sm" onClick={onNew}>
            <PlusIcon data-icon="inline-start" />
            New list
          </Button>
        )}
      </div>
      {lists.map((list) => (
        <Button
          key={list.id}
          variant={list.id === current ? "secondary" : "ghost"}
          className="h-auto justify-between gap-2 py-2"
          aria-current={list.id === current ? "page" : undefined}
          onClick={() => onSelect(list.id)}
        >
          <span className="flex min-w-0 flex-col items-start gap-1">
            <span className="max-w-full truncate">{list.name}</span>
            <AccessBadge list={list} />
          </span>
          <span
            className="text-xs text-muted-foreground"
            aria-label={`${list.openCount} open`}
          >
            {list.openCount}
          </span>
        </Button>
      ))}
    </nav>
  );
}

type RowActions = {
  today: string;
  canWrite: boolean;
  onToggle: (task: TaskRecord) => void;
  onOpen: (task: TaskRecord) => void;
};

const columns = ({
  today,
  canWrite,
  onToggle,
  onOpen,
}: RowActions): Columns<TaskRecord> => [
  {
    id: "done",
    header: "",
    size: 44,
    cell: ({ row }) => (
      <Checkbox
        checked={row.original.done}
        disabled={!canWrite}
        aria-label={
          row.original.done
            ? `Reopen ${row.original.title}`
            : `Mark ${row.original.title} done`
        }
        onCheckedChange={() => onToggle(row.original)}
      />
    ),
  },
  {
    id: "title",
    header: "Task",
    size: 300,
    meta: { cellClassName: "truncate" },
    cell: ({ row }) => (
      <Button
        variant="link"
        className={`h-auto max-w-full justify-start p-0 ${row.original.done ? "text-muted-foreground line-through" : ""}`}
        onClick={() => onOpen(row.original)}
      >
        <span className="truncate">{row.original.title}</span>
      </Button>
    ),
  },
  {
    id: "assignee",
    header: "Assignee",
    size: 150,
    meta: { cellClassName: "truncate" },
    cell: ({ row }) =>
      row.original.assignee?.name ?? (
        <span className="text-muted-foreground">Unassigned</span>
      ),
  },
  {
    id: "due",
    header: "Due date",
    size: 120,
    cell: ({ row }) => (
      <span
        className={
          isOverdue(row.original, today)
            ? "text-destructive"
            : row.original.dueDate
              ? undefined
              : "text-muted-foreground"
        }
      >
        {dueText(row.original.dueDate)}
      </span>
    ),
  },
  {
    id: "priority",
    header: "Priority",
    size: 100,
    cell: ({ row }) => <PriorityBadge priority={row.original.priority} />,
  },
  {
    id: "status",
    header: "Status",
    size: 120,
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
];

/** One compact row per task on a phone. */
function TaskRows({
  tasks,
  actions,
}: {
  tasks: TaskRecord[];
  actions: RowActions;
}) {
  return (
    <ItemGroup>
      {tasks.map((task) => (
        <Item key={task.id} size="sm" onClick={() => actions.onOpen(task)}>
          <ItemMedia>
            <Checkbox
              checked={task.done}
              disabled={!actions.canWrite}
              aria-label={
                task.done ? `Reopen ${task.title}` : `Mark ${task.title} done`
              }
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={() => actions.onToggle(task)}
            />
          </ItemMedia>
          <ItemContent>
            <ItemTitle
              className={
                task.done ? "text-muted-foreground line-through" : undefined
              }
            >
              {task.title}
            </ItemTitle>
            <ItemDescription
              className={
                isOverdue(task, actions.today) ? "text-destructive" : undefined
              }
            >
              {task.assignee?.name ?? "Unassigned"} · {dueText(task.dueDate)}
            </ItemDescription>
          </ItemContent>
          <ItemActions className="flex-col items-end">
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.status} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

function Workspace({
  console,
  initialAgent,
  canWrite,
  initialList,
  initialTask,
}: {
  console: Console;
  initialAgent: string;
  canWrite: boolean;
  initialList: string | null;
  initialTask: string | null;
}) {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const [agent, setAgent] = useState(initialAgent);
  const [listId, setListId] = useState<string | null>(initialList);
  const [version, setVersion] = useState(0);
  const [q, setQ] = useState("");
  const [state, setState] = useState<StateFilter>("open");
  const [dialog, setDialog] = useState<
    { kind: "new" } | { kind: "task"; task: TaskRecord } | null
  >(null);
  // The dialog keeps its content while it fades out, so it is closed by this flag and not by clearing `dialog`.
  const [dialogOpen, setDialogOpen] = useState(false);
  const show = (next: NonNullable<typeof dialog>) => {
    setDialog(next);
    setDialogOpen(true);
  };
  const [listDialog, setListDialog] = useState<"new" | "rename" | null>(null);
  const [deleting, setDeleting] = useState<"task" | "list" | null>(null);
  // A dialog opened from the list menu waits until the menu has closed and returned focus, so no focused element is hidden from assistive technology.
  const afterMenu = useRef<(() => void) | null>(null);
  // True from the menu item click until the menu opens again: the menu must not return focus to its button then.
  const handingOver = useRef(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  // Focus goes back to the menu button only when the dialog came from that menu ("New list" comes from the sidebar).
  const fromMenu = useRef(false);
  const backToMenu = () =>
    (fromMenu.current ? menuButton.current : null) ?? true;
  const [deepTask, setDeepTask] = useState(initialTask);

  const [lists, reloadLists] = useLoad(`${agent}:${version}`, (signal) =>
    tasksApi.lists(agent, signal),
  );
  const all = lists.status === "ready" ? lists.data : null;
  const list = all?.find((l) => l.id === listId) ?? all?.[0] ?? null;
  const [tasks, reloadTasks] = useLoad(
    list ? `${agent}:${list.id}:${version}` : null,
    (signal) => tasksApi.tasks(agent, list!.id, signal),
  );
  const loaded = tasks.status === "ready" ? tasks.data : null;
  const shown = useMemo(
    () => (loaded ? visibleTasks(loaded, state, q) : []),
    [loaded, state, q],
  );
  const [today] = useState(todayInDubai);
  const reload = () => setVersion((n) => n + 1);

  // A link to one task (from a calendar deadline) opens it, in whichever list it belongs to.
  useEffect(() => {
    if (!deepTask) return;
    const controller = new AbortController();
    tasksApi.get(agent, deepTask, controller.signal).then(
      (task) => {
        if (controller.signal.aborted) return;
        setListId(task.list.id);
        show({ kind: "task", task });
        setDeepTask(null);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        toast.error(planningErrorText(error));
        setDeepTask(null);
      },
    );
    return () => controller.abort();
  }, [agent, deepTask]);

  const selectList = (id: string) => {
    setListId(id);
    setQ("");
    rememberAddress({ list: id, task: null });
  };
  const changeAgent = (slug: string) => {
    if (slug === agent) return;
    setAgent(slug);
    setListId(null);
    setQ("");
    rememberAddress({ agent: slug, list: null, task: null });
  };

  const toggle = async (task: TaskRecord) => {
    try {
      await tasksApi.update(agent, task.id, {
        status: task.done ? "todo" : "done",
      });
      reload();
    } catch (error) {
      toast.error(planningErrorText(error));
    }
  };

  const removeTask = async () => {
    if (dialog?.kind !== "task") return;
    const task = dialog.task;
    await tasksApi.remove(agent, task.id);
    setDialogOpen(false);
    reload();
    toast.success(`Deleted ${task.title}`);
  };
  const removeList = async () => {
    if (!list) return;
    const result = await tasksApi.removeList(agent, list.id);
    setListId(null);
    reload();
    toast.success(
      `Deleted ${list.name}${result.tasksRemoved ? ` and ${result.tasksRemoved} task${result.tasksRemoved === 1 ? "" : "s"}` : ""}`,
    );
  };

  const actions: RowActions = {
    today,
    canWrite,
    onToggle: (task) => void toggle(task),
    onOpen: (task) => show({ kind: "task", task }),
  };
  const agentName = console.agents.find((a) => a.slug === agent)?.name ?? agent;
  const gridColumns = useMemo(
    () =>
      columns({
        today,
        canWrite,
        onToggle: (task) => void toggle(task),
        onOpen: (task) => show({ kind: "task", task }),
      }),
    [today, canWrite],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  const body = () => {
    if (tasks.status === "loading") {
      return (
        <div
          className="grid gap-2 p-4"
          aria-busy="true"
          aria-label="Loading tasks"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      );
    }
    if (tasks.status === "error")
      return (
        <Problem
          title="Couldn't load the tasks"
          message={tasks.message}
          retry={reloadTasks}
        />
      );
    if (shown.length === 0) {
      if (q.trim())
        return (
          <Notice
            Icon={SquareBulletListIcon}
            title="No matching tasks"
            description="Try another search."
          />
        );
      if (state === "done")
        return (
          <Notice
            Icon={CheckIcon}
            title="No completed tasks"
            description="Completed tasks appear here."
          />
        );
      return (
        <Notice
          Icon={CheckIcon}
          title={state === "open" ? "No open tasks" : "No tasks yet"}
          description="Add a task to this list to get started."
        />
      );
    }
    return isMobile ? (
      <TaskRows tasks={shown} actions={actions} />
    ) : (
      <div className="p-3 sm:p-4">
        <GridFrame
          columns={gridColumns}
          data={shown}
          emptyMessage="No matching tasks"
        />
      </div>
    );
  };

  const listOptions = (all ?? []).map((l) => ({
    value: l.id,
    label: `${l.name} (${l.openCount})`,
  }));
  const canManageList = Boolean(
    list && canWrite && (list.can.rename || list.can.delete),
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      {!isMobile && all && (
        <>
          <ListNav
            lists={all}
            current={list?.id ?? null}
            onSelect={selectList}
            onNew={
              canWrite
                ? () => {
                    fromMenu.current = false;
                    setListDialog("new");
                  }
                : null
            }
          />
          <Separator orientation="vertical" />
        </>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-xl leading-6 font-semibold tracking-tight">
                {list?.name ?? "Tasks"}
              </h1>
              {list && <AccessBadge list={list} />}
              {canManageList && list && (
                <DropdownMenu
                  onOpenChange={(open) => {
                    if (open) handingOver.current = false;
                  }}
                  onOpenChangeComplete={(open) => {
                    if (open) return;
                    const next = afterMenu.current;
                    afterMenu.current = null;
                    if (!next) return;
                    // The menu button must not keep focus while the page behind the dialog is hidden; the dialog gives focus back to it on close.
                    menuButton.current?.blur();
                    fromMenu.current = true;
                    next();
                  }}
                >
                  <DropdownMenuTrigger
                    ref={menuButton}
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="List menu"
                      />
                    }
                  >
                    <DotsHorizontalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    // Choosing Rename or Delete hands focus to the dialog, which gives it back to the menu button when it closes.
                    finalFocus={() => !handingOver.current}
                  >
                    {list.can.rename && (
                      <DropdownMenuItem
                        onClick={() => (
                          (handingOver.current = true),
                          (afterMenu.current = () => setListDialog("rename"))
                        )}
                      >
                        Rename
                      </DropdownMenuItem>
                    )}
                    {list.can.delete && (
                      <DropdownMenuItem
                        onClick={() => (
                          (handingOver.current = true),
                          (afterMenu.current = () => setDeleting("list"))
                        )}
                      >
                        Delete list
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {agentName}
              {list?.access === "shared" && list.team
                ? ` · Shared with ${list.team.name}`
                : list
                  ? " · Private to this agent"
                  : ""}
            </p>
          </div>
          <AgentPicker
            agents={console.agents}
            agent={agent}
            onAgent={changeAgent}
            label="View tasks of"
          />
          <Button
            variant="outline"
            onClick={() =>
              void router.visit(calendarHref(console, { agent, tasks: "1" }))
            }
          >
            <CalendarDotsIcon data-icon="inline-start" />
            View calendar
          </Button>
          {canWrite && list?.can.addTasks && (
            <Button onClick={() => show({ kind: "new" })}>
              <PlusIcon data-icon="inline-start" />
              New task
            </Button>
          )}
        </div>
        <Separator />
        {isMobile && all && (
          <div className="flex items-center gap-2 px-3 py-2">
            <Select
              items={listOptions}
              value={list?.id ?? ""}
              onValueChange={(value) => selectList(value as string)}
              disabled={listOptions.length === 0}
            >
              <SelectTrigger aria-label="Task list" className="min-w-0 flex-1">
                <SelectValue placeholder="No task lists" />
              </SelectTrigger>
              <SelectContent>
                {listOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canWrite && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setListDialog("new")}
              >
                New list
              </Button>
            )}
          </div>
        )}
        {lists.status === "loading" && (
          <div className="p-4" aria-busy="true">
            <Skeleton className="h-10 w-full" />
          </div>
        )}
        {lists.status === "error" && (
          <Problem
            title="Couldn't load your lists"
            message={lists.message}
            retry={reloadLists}
          />
        )}
        {all && all.length === 0 && (
          <Notice
            Icon={SquareBulletListIcon}
            title="No lists yet"
            description={
              canWrite
                ? "Create a list to start adding tasks."
                : "This agent has no task lists."
            }
          />
        )}
        {list && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-3 py-3 sm:px-4">
              <Input
                type="search"
                aria-label="Search this list"
                placeholder="Search this list"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                maxLength={100}
                className="w-full sm:w-64"
              />
              <ToggleGroup
                aria-label="Show tasks"
                variant="outline"
                size="sm"
                spacing={0}
                value={[state]}
                onValueChange={(value) =>
                  value[0] && setState(value[0] as StateFilter)
                }
              >
                {(Object.keys(FILTER_LABELS) as StateFilter[]).map((key) => (
                  <ToggleGroupItem key={key} value={key}>
                    {FILTER_LABELS[key]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">{body()}</div>
          </>
        )}
      </div>
      {list && (
        <TaskDialog
          open={dialogOpen && dialog !== null}
          onOpenChange={(open) => !open && setDialogOpen(false)}
          agent={agent}
          agentName={agentName}
          list={
            dialog?.kind === "task"
              ? (all?.find((l) => l.id === dialog.task.list.id) ?? list)
              : list
          }
          task={dialog?.kind === "task" ? dialog.task : null}
          readOnly={!canWrite}
          onSaved={(saved) => {
            reload();
            toast.success(
              dialog?.kind === "task"
                ? `Saved ${saved.title}`
                : `Created ${saved.title}`,
            );
          }}
          onDelete={() => setDeleting("task")}
        />
      )}
      <ListDialog
        open={listDialog !== null}
        onOpenChange={(open) => !open && setListDialog(null)}
        agent={agent}
        finalFocus={backToMenu}
        list={listDialog === "rename" ? list : null}
        onSaved={(saved) => {
          reload();
          setListId(saved.id);
          rememberAddress({ list: saved.id });
          toast.success(
            listDialog === "rename"
              ? `Renamed to ${saved.name}`
              : `Created ${saved.name}`,
          );
        }}
      />
      <ConfirmDelete
        open={deleting === "task"}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this task?"
        description={
          dialog?.kind === "task"
            ? `“${dialog.task.title}” is removed from ${dialog.task.list.name}.`
            : ""
        }
        onConfirm={removeTask}
      />
      <ConfirmDelete
        finalFocus={backToMenu}
        open={deleting === "list"}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this list and its tasks?"
        description={
          list
            ? `“${list.name}” and its ${list.taskCount} task${list.taskCount === 1 ? "" : "s"} are removed for everyone it is shared with.`
            : ""
        }
        onConfirm={removeList}
      />
    </div>
  );
}

export function TasksScreen({ console, agent, canWrite, list, task }: Props) {
  return (
    <ConsoleShell console={console} section="Tasks" fill>
      {agent ? (
        <Workspace
          key="tasks"
          console={console}
          initialAgent={agent}
          canWrite={canWrite}
          initialList={list}
          initialTask={task}
        />
      ) : (
        <EmptyState
          Icon={SquareBulletListIcon}
          title="Add an agent to see its tasks"
        />
      )}
    </ConsoleShell>
  );
}
