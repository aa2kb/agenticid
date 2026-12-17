-- void:allow-destructive
-- Not destructive: no table or column is dropped. Void's check matches the word "drop" (the avatar shape) and the guard triggers below.
CREATE TABLE `agent_team_invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`team_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`invited_by_type` text NOT NULL,
	`invited_by_id` text NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`responded_at` integer,
	FOREIGN KEY (`workspace_id`,`team_id`) REFERENCES `agent_teams`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_team_invitations_pending` ON `agent_team_invitations` (`team_id`,`agent_id`) WHERE "agent_team_invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX `agent_team_invitations_agent` ON `agent_team_invitations` (`workspace_id`,`agent_id`,`status`);--> statement-breakpoint
CREATE INDEX `agent_team_invitations_team` ON `agent_team_invitations` (`workspace_id`,`team_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `team_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`team_id` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text DEFAULT '' NOT NULL,
	`action` text NOT NULL,
	`subject_agent_id` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`team_id`) REFERENCES `agent_teams`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `team_events_team` ON `team_events` (`workspace_id`,`team_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `team_events_subject` ON `team_events` (`workspace_id`,`subject_agent_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `agent_team_members` ADD `role` text DEFAULT 'member' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `agent_team_members_one_owner` ON `agent_team_members` (`team_id`) WHERE "agent_team_members"."role" = 'owner';--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `name_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `kind` text DEFAULT 'custom' NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `status` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_teams` ADD `archived_at` integer;--> statement-breakpoint
-- Teams: existing rows (fixtures only) get a name key that cannot collide.
UPDATE `agent_teams` SET `name_key` = lower(`name`) || '~' || `id`, `updated_at` = `created_at`;--> statement-breakpoint
CREATE UNIQUE INDEX `agent_teams_name` ON `agent_teams` (`workspace_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `agent_teams_one_all_agents` ON `agent_teams` (`workspace_id`) WHERE "agent_teams"."kind" = 'all_agents';--> statement-breakpoint
ALTER TABLE `agents` ADD `can_create_teams` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `agents` ADD `avatar_shape` text DEFAULT 'cloud' NOT NULL;--> statement-breakpoint
ALTER TABLE `agents` ADD `avatar_eyes` text DEFAULT 'round' NOT NULL;--> statement-breakpoint
ALTER TABLE `agents` ADD `avatar_color` text DEFAULT 'indigo' NOT NULL;--> statement-breakpoint
-- Every workspace has exactly one All Agents team, with an id derived from the workspace id (never from a name).
INSERT INTO `agent_teams` (`id`, `workspace_id`, `name`, `name_key`, `description`, `kind`, `status`, `created_at`, `updated_at`)
SELECT 'tm_all_' || substr(`id`, 4), `id`, 'All Agents', 'all agents', 'Every active agent of the workspace, automatically.', 'all_agents', 'active', `created_at`, `created_at` FROM `workspaces`;--> statement-breakpoint
-- Agents that existed before avatars get one, picked once and kept.
UPDATE `agents` SET
  `avatar_shape` = CASE abs(random()) % 8 WHEN 0 THEN 'cloud' WHEN 1 THEN 'pebble' WHEN 2 THEN 'bean' WHEN 3 THEN 'puff' WHEN 4 THEN 'drop' WHEN 5 THEN 'petal' WHEN 6 THEN 'wave' ELSE 'bloom' END,
  `avatar_eyes` = CASE abs(random()) % 6 WHEN 0 THEN 'round' WHEN 1 THEN 'wide' WHEN 2 THEN 'sleepy' WHEN 3 THEN 'happy' WHEN 4 THEN 'wink' ELSE 'focus' END,
  `avatar_color` = CASE abs(random()) % 8 WHEN 0 THEN 'indigo' WHEN 1 THEN 'violet' WHEN 2 THEN 'rose' WHEN 3 THEN 'amber' WHEN 4 THEN 'emerald' WHEN 5 THEN 'sky' WHEN 6 THEN 'teal' ELSE 'slate' END;--> statement-breakpoint
-- All Agents is automatic: it keeps its kind, name and status, has no stored members and is never deleted.
CREATE TRIGGER `agent_teams_all_agents_final` BEFORE UPDATE OF `kind`, `name`, `name_key`, `status`, `workspace_id` ON `agent_teams`
WHEN OLD.kind = 'all_agents' AND (NEW.kind <> OLD.kind OR NEW.name <> OLD.name OR NEW.name_key <> OLD.name_key OR NEW.status <> OLD.status OR NEW.workspace_id <> OLD.workspace_id)
BEGIN
  SELECT RAISE(ABORT, 'All Agents cannot be renamed, archived or changed');
END;--> statement-breakpoint
CREATE TRIGGER `agent_teams_kind_final` BEFORE UPDATE OF `kind` ON `agent_teams`
WHEN NEW.kind <> OLD.kind
BEGIN
  SELECT RAISE(ABORT, 'a team keeps its kind');
END;--> statement-breakpoint
CREATE TRIGGER `agent_teams_no_delete` BEFORE DELETE ON `agent_teams`
BEGIN
  SELECT RAISE(ABORT, 'teams are archived, never deleted');
END;--> statement-breakpoint
CREATE TRIGGER `agent_team_members_custom_only` BEFORE INSERT ON `agent_team_members`
WHEN NOT EXISTS (SELECT 1 FROM agent_teams WHERE id = NEW.team_id AND workspace_id = NEW.workspace_id AND kind = 'custom')
BEGIN
  SELECT RAISE(ABORT, 'members are stored for custom teams only');
END;--> statement-breakpoint
-- An owner is replaced by a transfer, never removed.
CREATE TRIGGER `agent_team_members_owner_stays` BEFORE DELETE ON `agent_team_members`
WHEN OLD.role = 'owner'
BEGIN
  SELECT RAISE(ABORT, 'the owner cannot be removed; transfer ownership first');
END;--> statement-breakpoint
-- Activity is append-only.
CREATE TRIGGER `team_events_no_update` BEFORE UPDATE ON `team_events`
BEGIN
  SELECT RAISE(ABORT, 'team activity cannot be changed');
END;--> statement-breakpoint
CREATE TRIGGER `team_events_no_delete` BEFORE DELETE ON `team_events`
BEGIN
  SELECT RAISE(ABORT, 'team activity cannot be deleted');
END;
