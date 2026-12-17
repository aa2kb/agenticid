import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterContext, SharedContext } from "@void/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarScreen } from "@/components/planning/calendar-screen";
import { TasksScreen } from "@/components/planning/tasks-screen";
import type { Console } from "@/lib/console/types";

vi.mock("@/lib/auth-client", async () => (await import("../support/auth-mock")).authClientMock());
vi.mock("void/client", () => ({ fetch: vi.fn() }));
vi.mock("@/lib/navigate", () => ({ loadPage: vi.fn() }));

const console_: Console = {
  mode: "live",
  basePath: "/app",
  workspaceName: "Acme",
  account: { name: "Ana", email: "ana@example.com" },
  agents: [
    { slug: "ada", name: "Ada" },
    { slug: "bob", name: "Bob" },
  ] as Console["agents"],
};

const visit = vi.fn();
const show = (ui: ReactNode) =>
  render(
    <SharedContext.Provider value={{ user: null } as never}>
      <RouterContext.Provider value={{ visit } as never}>{ui}</RouterContext.Provider>
    </SharedContext.Provider>,
  );

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
type Routes = Record<string, (url: URL, init?: RequestInit) => Promise<Response>>;
function serve(routes: Routes) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "https://app.example.com");
      calls.push(`${init?.method ?? "GET"} ${url.pathname}${url.search}`);
      const route = routes[`${init?.method ?? "GET"} ${url.pathname}`];
      return route ? route(url, init) : json({ error: { code: "not_found", message: "No such route" } }, 404);
    }),
  );
  return calls;
}

const ada = { id: "ag_ada", slug: "ada", name: "Ada" };
const at = "2026-12-08T10:00:00+04:00";
const event = (over: Record<string, unknown> = {}) => ({
  id: "ev_1",
  title: "Standup",
  notes: "",
  location: "",
  allDay: false,
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
  repeat: "none",
  organizer: ada,
  role: "organizer",
  response: null,
  guests: [],
  can: { edit: true, delete: true, respond: false },
  createdAt: at,
  updatedAt: at,
  ...over,
});
const list = (over: Record<string, unknown> = {}) => ({
  id: "tl_1",
  name: "Launch",
  access: "personal",
  team: null,
  openCount: 1,
  taskCount: 2,
  can: { addTasks: true, rename: true, delete: true },
  createdAt: at,
  updatedAt: at,
  ...over,
});
const task = (over: Record<string, unknown> = {}) => ({
  id: "tk_1",
  list: { id: "tl_1", name: "Launch", access: "personal", team: null },
  title: "Write the plan",
  notes: "",
  assignee: ada,
  dueDate: "2026-12-15",
  status: "todo",
  priority: "high",
  done: false,
  createdBy: ada,
  createdAt: at,
  updatedAt: at,
  completedAt: null,
  ...over,
});

beforeEach(() => {
  visit.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T06:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("calendar screen", () => {
  it("opens on the month with the view choices, and shows an event of the agent's calendar", async () => {
    const calls = serve({ "GET /api/calendar/events": () => json({ agent: ada, events: [event()], next: null, total: 1, from: "2026-11-01", to: "2026-12-31" }) });
    show(<CalendarScreen console={console_} agent="ada" canWrite deadlines={false} />);
    expect(await screen.findByText("Standup")).toBeInTheDocument();
    const views = within(screen.getByRole("group", { name: "Calendar view" }));
    for (const name of ["Month", "Week", "Day", "Agenda"]) expect(views.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.getByText(/Dubai time/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New event" })).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith("GET /api/calendar/events?") && c.includes("agent=ada"))).toBe(true);
    // Task deadlines are off until asked for, and the calendar does not ask for them.
    expect(calls.some((c) => c.includes("task-deadlines"))).toBe(false);
    expect(screen.getByRole("checkbox", { name: "Show my task deadlines" })).not.toBeChecked();
  });

  it("shows only open task deadlines when asked, and a member without write rights cannot add events", async () => {
    const calls = serve({
      "GET /api/calendar/events": () => json({ agent: ada, events: [], next: null, total: 0, from: "2026-11-01", to: "2026-12-31" }),
      "GET /api/calendar/task-deadlines": () => json({ agent: ada, deadlines: [{ taskId: "tk_1", title: "Write the plan", date: "2026-12-15", status: "todo", priority: "high", list: { id: "tl_1", name: "Launch" } }] }),
    });
    show(<CalendarScreen console={console_} agent="ada" canWrite={false} deadlines />);
    expect(await screen.findByText("Due: Write the plan")).toBeInTheDocument();
    expect(calls.some((c) => c.includes("task-deadlines") && c.includes("agent=ada"))).toBe(true);
    expect(screen.queryByRole("button", { name: "New event" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Due: Write the plan"));
    await waitFor(() => expect(visit).toHaveBeenCalled());
    expect(String(visit.mock.calls[0][0])).toContain("/app/tasks");
    expect(String(visit.mock.calls[0][0])).toContain("task=tk_1");
  });

  it("checks the time range before saving a new event", async () => {
    const calls = serve({ "GET /api/calendar/events": () => json({ agent: ada, events: [], next: null, total: 0, from: "2026-11-01", to: "2026-12-31" }) });
    show(<CalendarScreen console={console_} agent="ada" canWrite deadlines={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "New event" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Create event|Save/ }));
    expect(await within(dialog).findByText("Enter an event title.")).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });
});

describe("tasks screen", () => {
  const routes = (over: Routes = {}): Routes => ({
    "GET /api/tasks/lists": () => json({ agent: ada, lists: [list(), list({ id: "tl_2", name: "Team plan", access: "shared", team: { id: "tm_1", name: "Research", default: false } })] }),
    "GET /api/tasks": (url) =>
      json({
        agent: ada,
        tasks: url.searchParams.get("list") === "tl_2" ? [] : [task(), task({ id: "tk_2", title: "Review notes", status: "done", done: true, dueDate: null, completedAt: at })],
        next: null,
        total: 2,
      }),
    ...over,
  });

  it("lists the open tasks of the first list, and filters by Done and by search", async () => {
    serve(routes());
    show(<TasksScreen console={console_} agent="ada" canWrite list={null} task={null} />);
    expect(await screen.findByText("Write the plan")).toBeInTheDocument();
    expect(screen.queryByText("Review notes")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Review notes")).toBeInTheDocument();
    expect(screen.queryByText("Write the plan")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search this list" }), { target: { value: "zzz" } });
    expect(await screen.findByText("No matching tasks")).toBeInTheDocument();
  });

  it("marks a task done through its checkbox, and offers the calendar shortcut", async () => {
    const calls = serve(routes({ "PATCH /api/tasks/tk_1": () => json({ task: task({ status: "done", done: true }) }) }));
    show(<TasksScreen console={console_} agent="ada" canWrite list={null} task={null} />);
    await screen.findByText("Write the plan");
    const checkbox = screen.getAllByRole("checkbox").find((box) => box.getAttribute("aria-label")?.includes("Write the plan"));
    expect(checkbox).toBeTruthy();
    fireEvent.click(checkbox!);
    await waitFor(() => expect(calls.some((c) => c.startsWith("PATCH /api/tasks/tk_1"))).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "View calendar" }));
    await waitFor(() => expect(String(visit.mock.calls.at(-1)?.[0])).toContain("/app/calendar?"));
    expect(String(visit.mock.calls.at(-1)?.[0])).toContain("tasks=1");
  });

  it("on a phone with no lists, shows a switched-off selector that says why, and keeps New list", async () => {
    serve(routes({ "GET /api/tasks/lists": () => json({ agent: ada, lists: [] }) }));
    const width = window.innerWidth;
    window.innerWidth = 390;
    try {
      show(<TasksScreen console={console_} agent="ada" canWrite list={null} task={null} />);
      expect(await screen.findByText("No lists yet")).toBeInTheDocument();
      const selector = screen.getByRole("combobox", { name: "Task list" });
      expect(selector).toHaveTextContent("No task lists");
      expect(selector).toHaveAttribute("data-disabled");
      expect(screen.getByRole("button", { name: "New list" })).toBeEnabled();
    } finally {
      window.innerWidth = width;
    }
  });

  it("on a phone with lists, the selector stays usable", async () => {
    serve(routes());
    const width = window.innerWidth;
    window.innerWidth = 390;
    try {
      show(<TasksScreen console={console_} agent="ada" canWrite list={null} task={null} />);
      await screen.findByText("Write the plan");
      const selector = screen.getByRole("combobox", { name: "Task list" });
      expect(selector).not.toHaveAttribute("data-disabled");
    } finally {
      window.innerWidth = width;
    }
  });

  it("is read-only for a member who cannot write, and says when a list has no tasks", async () => {
    serve(routes());
    show(<TasksScreen console={console_} agent="ada" canWrite={false} list="tl_2" task={null} />);
    expect(await screen.findByText("No open tasks")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New task" })).not.toBeInTheDocument();
  });
});
