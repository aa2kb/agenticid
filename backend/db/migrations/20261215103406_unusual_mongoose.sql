CREATE TABLE `search_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text NOT NULL,
	`agent_id` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT 'all' NOT NULL,
	`via` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `search_events_agent` ON `search_events` (`workspace_id`,`agent_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `search_indexes` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`source_id` text DEFAULT '' NOT NULL,
	`instance` text NOT NULL,
	`signature` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`synced_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `search_indexes_source` ON `search_indexes` (`workspace_id`,`kind`,`source_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `search_indexes_instance` ON `search_indexes` (`instance`);--> statement-breakpoint
-- What the workspace-wide index reads: one row per searchable record (docs/specs/2026-12-15-workspace-search.md). A view, so the
-- index always reads current data and no write path has to remember to update a copy. `id` is `<kind>__<item id>`.
CREATE VIEW `search_records` AS
SELECT `workspace_id`, 'task__' || `id` AS `id`, 'task' AS `kind`, `title`, trim(`notes`) AS `content`, `updated_at` FROM `tasks`
UNION ALL SELECT `workspace_id`, 'list__' || `id`, 'list', `name`, '', `updated_at` FROM `task_lists`
UNION ALL SELECT `workspace_id`, 'event__' || `id`, 'event', `title`, trim(`notes` || ' ' || `location`), `updated_at` FROM `calendar_events`
UNION ALL SELECT `workspace_id`, 'message__' || `id`, 'message', CASE WHEN `subject` = '' THEN '(no subject)' ELSE `subject` END, trim(`from_name` || ' ' || `from_address` || ' ' || `snippet`), `received_at` FROM `messages`
UNION ALL SELECT `workspace_id`, 'agent__' || `id`, 'agent', `display_name`, trim(`title` || ' ' || `team` || ' ' || `slug`), `created_at` FROM `agents`;
--> statement-breakpoint
-- Databases are a second view: one view over all six tables makes the local D1 runtime (workerd) fail every query ("internal error"), so each view stays at five or fewer.
CREATE VIEW `search_database_records` AS
SELECT `workspace_id`, 'database__' || `id` AS `id`, 'database' AS `kind`, `name` AS `title`, `description` AS `content`, `updated_at` FROM `databases` WHERE `status` = 'active';
