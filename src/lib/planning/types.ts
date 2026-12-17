/** What the Calendar and Tasks API returns, as the console reads it (the shapes of src/server/planning/schemas.ts). */
export type AgentRef = { id: string; slug: string; name: string };
export type Response = "needs_response" | "accepted" | "tentative" | "declined";
export type Repeat = "none" | "daily" | "weekly" | "monthly";

export type Guest = {
  email: string;
  agent: AgentRef | null;
  response: Response;
  delivery: "agent" | "emailed" | "not_sent" | "failed";
};

export type CalendarEventRecord = {
  id: string;
  title: string;
  notes: string;
  location: string;
  allDay: boolean;
  start: string;
  end: string;
  repeat: Repeat;
  organizer: AgentRef | null;
  role: "organizer" | "guest";
  response: Response | null;
  guests: Guest[];
  can: { edit: boolean; delete: boolean; respond: boolean };
  createdAt: string;
  updatedAt: string;
};

export type EventInput = {
  title: string;
  notes?: string;
  location?: string;
  allDay?: boolean;
  start: string;
  end?: string;
  repeat?: Repeat;
  guests?: string[];
};
export type EventChange = Partial<EventInput>;

export type TaskDeadline = {
  taskId: string;
  title: string;
  date: string;
  status: TaskStatus;
  priority: TaskPriority;
  list: { id: string; name: string };
};

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "normal" | "high" | "urgent";

export type TaskListRecord = {
  id: string;
  name: string;
  access: "personal" | "shared";
  team: { id: string; name: string; default: boolean } | null;
  openCount: number;
  taskCount: number;
  can: { addTasks: boolean; rename: boolean; delete: boolean };
  createdAt: string;
  updatedAt: string;
};

export type TaskRecord = {
  id: string;
  list: {
    id: string;
    name: string;
    access: "personal" | "shared";
    team: { id: string; name: string } | null;
  };
  title: string;
  notes: string;
  assignee: AgentRef | null;
  dueDate: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  done: boolean;
  createdBy: AgentRef | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type TaskInput = {
  list: string;
  title: string;
  notes?: string;
  assignee?: string | null;
  dueDate?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
};
export type TaskChange = Partial<Omit<TaskInput, "list">>;

export type ShareTarget = { id: string; name: string; default: boolean };
