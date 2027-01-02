/** Task lists and tasks, and the activity of both the calendar and the tasks. */
import { sql } from "drizzle-orm";
import { foreignKey, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { epoch } from "./epoch.ts";
import { agentTeams } from "./teams.ts";

/** A to-do list: personal (`teamId` empty, owned by `ownerAgentId`) or shared with one team (every member of it may use it). */
export const taskLists = pgTable(
  "task_lists",
  {
    id: text("id").primaryKey(), // tl_…
    workspaceId: text("workspace_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lower-case: unique among the owner's personal lists, or among a team's lists
    ownerAgentId: text("owner_agent_id").notNull(), // who created it (the owner of a personal list)
    teamId: text("team_id"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("task_lists_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("task_lists_personal_name")
      .on(t.workspaceId, t.ownerAgentId, t.nameKey)
      .where(sql`${t.teamId} is null`),
    uniqueIndex("task_lists_team_name")
      .on(t.teamId, t.nameKey)
      .where(sql`${t.teamId} is not null`),
    index("task_lists_team").on(t.workspaceId, t.teamId),
    foreignKey({
      columns: [t.workspaceId, t.ownerAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.teamId],
      foreignColumns: [agentTeams.workspaceId, agentTeams.id],
    }),
  ],
);

/** One task. `dueDate` is a calendar day (YYYY-MM-DD, Asia/Dubai), not an instant. */
export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(), // tk_…
    workspaceId: text("workspace_id").notNull(),
    listId: text("list_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    assigneeAgentId: text("assignee_agent_id"),
    dueDate: text("due_date"),
    status: text("status", { enum: ["todo", "in_progress", "done"] })
      .notNull()
      .default("todo"),
    priority: text("priority", { enum: ["low", "normal", "high", "urgent"] })
      .notNull()
      .default("normal"),
    createdByAgentId: text("created_by_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    completedAt: epoch("completed_at"),
  },
  (t) => [
    uniqueIndex("tasks_workspace_id").on(t.workspaceId, t.id),
    index("tasks_list").on(t.workspaceId, t.listId, t.status),
    index("tasks_assignee_due").on(t.workspaceId, t.assigneeAgentId, t.dueDate),
    foreignKey({
      columns: [t.workspaceId, t.listId],
      foreignColumns: [taskLists.workspaceId, taskLists.id],
    }),
  ],
);

/**
 * Who did what on a calendar or a task list (the profile's Calendar and Tasks activity). Only the action and the record
 * are kept; what a viewer may see is decided at read time from the record as it is then.
 * `subjectAgentId` is the agent whose calendar or work it was.
 */
export const planningEvents = pgTable(
  "planning_events",
  {
    id: text("id").primaryKey(), // pe_…
    workspaceId: text("workspace_id").notNull(),
    kind: text("kind", { enum: ["calendar", "tasks"] }).notNull(),
    action: text("action").notNull(),
    actorType: text("actor_type", { enum: ["agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull(),
    subjectAgentId: text("subject_agent_id").notNull(),
    recordId: text("record_id").notNull(), // ce_… or tk_…
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    index("planning_events_subject").on(t.workspaceId, t.subjectAgentId, t.createdAt),
    index("planning_events_record").on(t.workspaceId, t.recordId),
  ],
);
