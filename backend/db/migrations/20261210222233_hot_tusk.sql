CREATE TABLE `calendar_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`owner_agent_id` text NOT NULL,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`all_day` integer DEFAULT false NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`repeat` text DEFAULT 'none' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`owner_agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_events_workspace_id` ON `calendar_events` (`workspace_id`,`id`);--> statement-breakpoint
CREATE INDEX `calendar_events_owner` ON `calendar_events` (`workspace_id`,`owner_agent_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `calendar_guests` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`event_id` text NOT NULL,
	`email` text NOT NULL,
	`agent_id` text,
	`response` text DEFAULT 'needs_response' NOT NULL,
	`delivery` text DEFAULT 'not_sent' NOT NULL,
	`invited_at` integer NOT NULL,
	`responded_at` integer,
	FOREIGN KEY (`workspace_id`,`event_id`) REFERENCES `calendar_events`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_guests_event_email` ON `calendar_guests` (`event_id`,`email`);--> statement-breakpoint
CREATE INDEX `calendar_guests_agent` ON `calendar_guests` (`workspace_id`,`agent_id`,`response`);--> statement-breakpoint
CREATE TABLE `planning_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`action` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text NOT NULL,
	`subject_agent_id` text NOT NULL,
	`record_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `planning_events_subject` ON `planning_events` (`workspace_id`,`subject_agent_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `planning_events_record` ON `planning_events` (`workspace_id`,`record_id`);--> statement-breakpoint
CREATE TABLE `task_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`owner_agent_id` text NOT NULL,
	`team_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`owner_agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`team_id`) REFERENCES `agent_teams`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_lists_workspace_id` ON `task_lists` (`workspace_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `task_lists_personal_name` ON `task_lists` (`workspace_id`,`owner_agent_id`,`name_key`) WHERE "task_lists"."team_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `task_lists_team_name` ON `task_lists` (`team_id`,`name_key`) WHERE "task_lists"."team_id" is not null;--> statement-breakpoint
CREATE INDEX `task_lists_team` ON `task_lists` (`workspace_id`,`team_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`list_id` text NOT NULL,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`assignee_agent_id` text,
	`due_date` text,
	`status` text DEFAULT 'todo' NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`created_by_agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`workspace_id`,`list_id`) REFERENCES `task_lists`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_workspace_id` ON `tasks` (`workspace_id`,`id`);--> statement-breakpoint
CREATE INDEX `tasks_list` ON `tasks` (`workspace_id`,`list_id`,`status`);--> statement-breakpoint
CREATE INDEX `tasks_assignee_due` ON `tasks` (`workspace_id`,`assignee_agent_id`,`due_date`);