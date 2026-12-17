import { type FormEvent, useState } from "react";
import { ItemLinkButton } from "@/components/items/item-link-button";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLoad } from "@/components/drive/use-load";
import { PlanningError, planningErrorText, tasksApi } from "@/lib/planning/api";
import {
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
} from "@/lib/planning/task-format";
import type {
  AgentRef as PlanningAgent,
  ShareTarget,
  TaskChange,
  TaskListRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from "@/lib/planning/types";
import { teamsApi } from "@/lib/teams/api";

const UNASSIGNED = "none";

/** New list (name and who can see it) or rename (name only). Mounted only while open. */
function ListForm({
  agent,
  list,
  onDone,
  onSaved,
}: {
  agent: string;
  list: TaskListRecord | null;
  onDone: () => void;
  onSaved: (list: TaskListRecord) => void;
}) {
  const [name, setName] = useState(list?.name ?? "");
  const [access, setAccess] = useState("personal");
  const [targets] = useLoad<ShareTarget[]>(list ? null : agent, (signal) =>
    tasksApi.shareTargets(agent, signal),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = [
    { value: "personal", label: "Personal (only this agent)" },
  ...(targets.status === "ready"
      ? targets.data.map((t) => ({
          value: t.id,
          label: `Shared with ${t.name}`,
        }))
      : []),
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) return setError("Enter a list name.");
    setPending(true);
    setError(null);
    try {
      const saved = list
        ? await tasksApi.renameList(agent, list.id, clean)
        : await tasksApi.createList(agent, {
            name: clean,
            team: access === "personal" ? null : access,
          });
      onSaved(saved);
      onDone();
    } catch (caught) {
      setError(
        caught instanceof PlanningError && caught.code === "list_exists"
          ? "A list with this name already exists."
          : planningErrorText(caught),
      );
      setPending(false);
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{list ? "Rename list" : "New list"}</DialogTitle>
        <DialogDescription>
          {list
            ? "The tasks in it stay as they are."
            : "A personal list is private to this agent. A shared list is for the members of one team."}
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="list-name">Name</Label>
          <Input
            id="list-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoFocus
            autoComplete="off"
            aria-invalid={error ? true : undefined}
          />
        </div>
        {!list && (
          <div className="grid gap-2">
            <Label htmlFor="list-access">Access</Label>
            <Select
              items={options}
              value={access}
              onValueChange={(value) => setAccess(value as string)}
            >
              <SelectTrigger id="list-access" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : list ? "Save name" : "Create list"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function ListDialog({
  open,
  onOpenChange,
  finalFocus,
...rest
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: () => HTMLElement | boolean;
  agent: string;
  list: TaskListRecord | null;
  onSaved: (list: TaskListRecord) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent finalFocus={finalFocus}>
        <ListForm {...rest} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

type Option = { value: string; label: string };

/** Who may be given a task: this agent on a personal list, the active members of the team on a shared one. */
function useAssignees(
  agentSlug: string,
  agentName: string,
  list: TaskListRecord,
  current: PlanningAgent | null,
): Option[] {
  const teamId = list.access === "shared" ? (list.team?.id ?? null) : null;
  const [members] = useLoad<Option[]>(teamId, (signal) =>
    teamsApi
    .members(teamId!, { limit: 100 }, signal)
    .then((page) =>
        page.members
        .filter((m) => m.status === "active")
        .map((m) => ({ value: m.slug, label: m.name })),
      ),
  );
  const base: Option[] =
    list.access === "personal"
      ? [{ value: agentSlug, label: agentName }]
      : members.status === "ready"
        ? members.data
        : [];
  const options = [{ value: UNASSIGNED, label: "Unassigned" }, ...base];
  if (current && !options.some((o) => o.value === current.slug))
    options.push({ value: current.slug, label: current.name });
  return options;
}

type TaskFormState = {
  title: string;
  notes: string;
  assignee: string;
  dueDate: string;
  status: TaskStatus;
  priority: TaskPriority;
};

function TaskForm({
  agent,
  agentName,
  list,
  task,
  readOnly,
  onDone,
  onSaved,
  onDelete,
}: {
  agent: string;
  agentName: string;
  list: TaskListRecord;
  task: TaskRecord | null;
  readOnly: boolean;
  onDone: () => void;
  onSaved: (task: TaskRecord) => void;
  onDelete: () => void;
}) {
  const initial: TaskFormState = {
    title: task?.title ?? "",
    notes: task?.notes ?? "",
    assignee: task?.assignee?.slug ?? UNASSIGNED,
    dueDate: task?.dueDate ?? "",
    status: task?.status ?? "todo",
    priority: task?.priority ?? "normal",
  };
  const [form, setForm] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assignees = useAssignees(
    agent,
    agentName,
    list,
    task?.assignee ?? null,
  );
  const set = <K extends keyof TaskFormState>(
    key: K,
    value: TaskFormState[K],
  ) => setForm((f) => ({ ...f, [key]: value }));
  const statusOptions = STATUSES.map((value) => ({
    value,
    label: STATUS_LABELS[value],
  }));
  const priorityOptions = PRIORITIES.map((value) => ({
    value,
    label: PRIORITY_LABELS[value],
  }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return setError("Enter a task title.");
    setPending(true);
    setError(null);
    const assignee = form.assignee === UNASSIGNED ? null : form.assignee;
    try {
      let saved: TaskRecord;
      if (task) {
        // Only what changed is sent, so an assignee who has since left the team does not block editing the rest.
        const change: TaskChange = {};
        if (title !== task.title) change.title = title;
        if (form.notes.trim() !== task.notes) change.notes = form.notes.trim();
        if (form.assignee !== initial.assignee) change.assignee = assignee;
        if (form.dueDate !== initial.dueDate)
          change.dueDate = form.dueDate || null;
        if (form.status !== task.status) change.status = form.status;
        if (form.priority !== task.priority) change.priority = form.priority;
        saved = Object.keys(change).length
          ? await tasksApi.update(agent, task.id, change)
          : task;
      } else {
        saved = await tasksApi.create(agent, {
          list: list.id,
          title,
          notes: form.notes.trim(),
          assignee,
          dueDate: form.dueDate || null,
          status: form.status,
          priority: form.priority,
        });
      }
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
        <DialogTitle>
          {readOnly ? "Task" : task ? "Edit task" : "New task"}
        </DialogTitle>
        <DialogDescription>
          In {list.name}
          {list.access === "shared" && list.team
            ? `, shared with ${list.team.name}`
            : ", personal list"}
       .
        </DialogDescription>
      </DialogHeader>
      {task && (
        <div>
          <ItemLinkButton itemRef={`task/${task.id}`} agent={agent} />
        </div>
      )}
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <fieldset disabled={readOnly} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={200}
              autoFocus
              autoComplete="off"
              aria-invalid={
                error?.startsWith("Enter a task title") ? true : undefined
              }
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="task-assignee">Assignee</Label>
              <Select
                items={assignees}
                value={form.assignee}
                onValueChange={(value) => set("assignee", value as string)}
              >
                <SelectTrigger id="task-assignee" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assignees.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="task-due">Due date</Label>
              <Input
                id="task-due"
                type="date"
                value={form.dueDate}
                onChange={(e) => set("dueDate", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="task-status">Status</Label>
              <Select
                items={statusOptions}
                value={form.status}
                onValueChange={(value) => set("status", value as TaskStatus)}
              >
                <SelectTrigger id="task-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="task-priority">Priority</Label>
              <Select
                items={priorityOptions}
                value={form.priority}
                onValueChange={(value) =>
                  set("priority", value as TaskPriority)
                }
              >
                <SelectTrigger id="task-priority" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {priorityOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="task-notes">Notes</Label>
            <Textarea
              id="task-notes"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              maxLength={4000}
              rows={3}
            />
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!readOnly && (
          <DialogFooter className="gap-2 sm:justify-between">
            {task ? (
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
                {pending ? "Saving…" : task ? "Save changes" : "Create task"}
              </Button>
            </div>
          </DialogFooter>
        )}
      </form>
    </>
  );
}

export function TaskDialog({
  open,
  onOpenChange,
...rest
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: string;
  agentName: string;
  list: TaskListRecord;
  task: TaskRecord | null;
  readOnly: boolean;
  onSaved: (task: TaskRecord) => void;
  onDelete: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <TaskForm {...rest} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Confirms deleting a task or a list (a list takes its tasks with it). */
export function ConfirmDelete({
  title,
  description,
  open,
  onOpenChange,
  onConfirm,
  finalFocus,
}: {
  title: string;
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
  /** Where focus goes when the dialog closes (the menu button that led here, when it was opened from a menu); default: the usual. */
  finalFocus?: () => HTMLElement | boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caught) {
      setError(planningErrorText(caught));
    } finally {
      setPending(false);
    }
  };
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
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
