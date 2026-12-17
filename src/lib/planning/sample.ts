/**
 * Sample calendar and tasks for the Agentframe design preview (issue 140). The Calendar and Tasks screens read
 * /api/calendar and /api/tasks; here those reads are answered from memory in the browser, with dates counted from today so
 * the month is never empty. Every change is refused.
 */
import { intercept, json, missing } from "@/lib/demo/preview-fetch";
import type { AgentRef, CalendarEventRecord, Repeat, TaskDeadline, TaskListRecord, TaskPriority, TaskRecord, TaskStatus } from "./types";

const OPERATIONS: AgentRef = { id: "ag_operations", slug: "operations", name: "Operations" };
const BILLING: AgentRef = { id: "ag_billing", slug: "billing", name: "Billing" };
const SUPPORT: AgentRef = { id: "ag_support", slug: "support", name: "Support" };

const pad = (n: number) => String(n).padStart(2, "0");
const dayString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** A day `offset` days from today, at `hour`:00 local time, as an instant. */
function at(offset: number, hour: number, minutes = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, minutes, 0, 0);
  return d.toISOString();
}
function day(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dayString(d);
}

const STAMP = "2026-12-01T09:00:00.000Z";
const CAN = { edit: true, delete: true, respond: false };
const GUEST_CAN = { edit: false, delete: false, respond: true };

function event(id: string, title: string, start: string, end: string, extra: Partial<CalendarEventRecord> = {}): CalendarEventRecord {
  return {
    id,
    title,
    notes: "",
    location: "",
    allDay: false,
    start,
    end,
    repeat: "none" as Repeat,
    organizer: BILLING,
    role: "organizer",
    response: null,
    guests: [],
    can: CAN,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...extra,
  };
}

const events = (): CalendarEventRecord[] => [
  event("ev_standup", "Billing stand-up", at(0, 9), at(0, 9, 30), { repeat: "weekly", notes: "Open invoices and anything stuck.", guests: [{ email: "operations@acme.example", agent: OPERATIONS, response: "accepted", delivery: "agent" }] }),
  event("ev_review", "Invoice review", at(1, 14), at(1, 15), { location: "Video call", guests: [{ email: "support@acme.example", agent: SUPPORT, response: "tentative", delivery: "agent" }, { email: "finance@northwind.example", agent: null, response: "needs_response", delivery: "emailed" }] }),
  event("ev_weekly", "Weekly finance sync", at(2, 11), at(2, 12), { repeat: "weekly", organizer: OPERATIONS, role: "guest", response: "needs_response", can: GUEST_CAN, guests: [{ email: "billing@acme.example", agent: BILLING, response: "needs_response", delivery: "agent" }] }),
  event("ev_close", "Month-end close", day(4), day(5), { allDay: true, notes: "Lock December invoices." }),
  event("ev_renewal", "Northwind renewal call", at(6, 10), at(6, 10, 45), { location: "Phone", guests: [{ email: "finance@northwind.example", agent: null, response: "accepted", delivery: "emailed" }] }),
  event("ev_declined", "Vendor demo", at(3, 16), at(3, 17), { organizer: SUPPORT, role: "guest", response: "declined", can: GUEST_CAN }),
  event("ev_past", "Budget kickoff", at(-5, 13), at(-5, 14), { organizer: OPERATIONS, role: "guest", response: "accepted", can: GUEST_CAN }),
  event("ev_monthly", "Plan review", at(-10, 15), at(-10, 16), { repeat: "monthly" }),
];

const list = (id: string, name: string, access: "personal" | "shared", team: TaskListRecord["team"], open: number, total: number): TaskListRecord => ({
  id,
  name,
  access,
  team,
  openCount: open,
  taskCount: total,
  can: { addTasks: true, rename: true, delete: true },
  createdAt: STAMP,
  updatedAt: STAMP,
});

const TEAM = { id: "tm_finance", name: "Finance", default: false };
const LISTS: TaskListRecord[] = [list("tl_billing", "Billing", "personal", null, 4, 6), list("tl_close", "Month-end close", "shared", TEAM, 3, 4)];

function task(id: string, listId: string, title: string, status: TaskStatus, priority: TaskPriority, dueOffset: number | null, assignee: AgentRef | null, notes = ""): TaskRecord {
  const found = LISTS.find((l) => l.id === listId) as TaskListRecord;
  return {
    id,
    list: { id: found.id, name: found.name, access: found.access, team: found.team ? { id: found.team.id, name: found.team.name } : null },
    title,
    notes,
    assignee,
    dueDate: dueOffset === null ? null : day(dueOffset),
    status,
    priority,
    done: status === "done",
    createdBy: BILLING,
    createdAt: STAMP,
    updatedAt: STAMP,
    completedAt: status === "done" ? STAMP : null,
  };
}

const TASKS: TaskRecord[] = [
  task("tk_1", "tl_billing", "Send invoice INV-2041 to Northwind", "todo", "high", 1, BILLING, "Attach the signed MSA."),
  task("tk_2", "tl_billing", "Chase overdue Harbor Print invoice", "in_progress", "urgent", 0, BILLING),
  task("tk_3", "tl_billing", "Update payment policy page", "todo", "normal", 7, OPERATIONS),
  task("tk_4", "tl_billing", "Reconcile November payments", "todo", "low", null, null),
  task("tk_5", "tl_billing", "File Q4 summary", "done", "normal", -3, BILLING),
  task("tk_6", "tl_billing", "Archive 2025 contracts", "done", "low", -9, SUPPORT),
  task("tk_7", "tl_close", "Lock December invoices", "todo", "high", 4, OPERATIONS),
  task("tk_8", "tl_close", "Review accruals", "in_progress", "normal", 3, BILLING),
  task("tk_9", "tl_close", "Send close checklist", "todo", "normal", 2, SUPPORT),
  task("tk_10", "tl_close", "Collect receipts", "done", "low", -1, SUPPORT),
];

const deadlines = (): TaskDeadline[] =>
  TASKS.filter((t) => t.dueDate && !t.done).map((t) => ({ taskId: t.id, title: t.title, date: t.dueDate as string, status: t.status, priority: t.priority, list: { id: t.list.id, name: t.list.name } }));

function calendar(path: string[]): Response {
  const [part, id] = path;
  if (part === "events" && !id) return json({ events: events(), next: null });
  if (part === "events" && id) {
    const found = events().find((e) => e.id === id);
    return found ? json({ event: found }) : missing();
  }
  if (part === "task-deadlines") return json({ deadlines: deadlines() });
  return missing();
}

function tasks(path: string[], params: URLSearchParams): Response {
  const [first, id] = path;
  if (first === "lists" && !id) return json({ lists: LISTS });
  if (first === "teams") return json({ teams: [TEAM] });
  if (!first) {
    const listId = params.get("list");
    const wanted = listId ? TASKS.filter((t) => t.list.id === listId) : TASKS;
    return json({ tasks: wanted, next: null });
  }
  const found = TASKS.find((t) => t.id === first);
  return found ? json({ task: found }) : missing();
}

let installed = false;

/** Sends the Calendar and Tasks screens' reads to the sample data above. Safe to call more than once; browser only. */
export function installSamplePlanning(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  intercept("/api/calendar", calendar);
  intercept("/api/tasks", tasks);
}
