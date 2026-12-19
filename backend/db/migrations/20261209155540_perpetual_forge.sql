CREATE TABLE `agent_team_members` (
	`workspace_id` text NOT NULL,
	`team_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`team_id`, `agent_id`),
	FOREIGN KEY (`workspace_id`,`team_id`) REFERENCES `agent_teams`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `agent_team_members_agent` ON `agent_team_members` (`workspace_id`,`agent_id`);--> statement-breakpoint
CREATE TABLE `agent_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_teams_workspace_id` ON `agent_teams` (`workspace_id`,`id`);--> statement-breakpoint
CREATE TABLE `drive_buckets` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`drive_id` text NOT NULL,
	`team_uuid` text NOT NULL,
	`bucket_uuid` text NOT NULL,
	`logical_key` text NOT NULL,
	`physical_name` text NOT NULL,
	`status` text DEFAULT 'provisioning' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ready_at` integer,
	FOREIGN KEY (`workspace_id`,`drive_id`) REFERENCES `drives`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drive_buckets_drive_id_unique` ON `drive_buckets` (`drive_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `drive_buckets_logical_key_unique` ON `drive_buckets` (`logical_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `drive_buckets_physical_name_unique` ON `drive_buckets` (`physical_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `drive_buckets_ids` ON `drive_buckets` (`team_uuid`,`bucket_uuid`);--> statement-breakpoint
CREATE TABLE `drive_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`drive_id` text NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text NOT NULL,
	`role` text NOT NULL,
	`granted_by_agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`drive_id`) REFERENCES `drives`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drive_grants_subject` ON `drive_grants` (`drive_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE INDEX `drive_grants_workspace_subject` ON `drive_grants` (`workspace_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE TABLE `drive_nodes` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`drive_id` text NOT NULL,
	`parent_id` text DEFAULT '' NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`content_type` text DEFAULT '' NOT NULL,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`object_key` text DEFAULT '' NOT NULL,
	`created_by_agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`drive_id`) REFERENCES `drives`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drive_nodes_drive_id` ON `drive_nodes` (`drive_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `drive_nodes_folder_name` ON `drive_nodes` (`drive_id`,`parent_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `drives` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`owner_agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`owner_agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drives_workspace_id` ON `drives` (`workspace_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `drives_private_per_agent` ON `drives` (`workspace_id`,`owner_agent_id`) WHERE "drives"."kind" = 'private';--> statement-breakpoint
CREATE INDEX `drives_workspace_owner` ON `drives` (`workspace_id`,`owner_agent_id`);--> statement-breakpoint
ALTER TABLE `workspaces` ADD `team_uuid` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workspaces_team_uuid_unique` ON `workspaces` (`team_uuid`);--> statement-breakpoint
-- Drive: every existing workspace gets its immutable team UUID (version 4 layout), then it can never change.
UPDATE `workspaces` SET `team_uuid` = lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))) WHERE `team_uuid` IS NULL;--> statement-breakpoint
CREATE TRIGGER `workspaces_team_uuid_final` BEFORE UPDATE OF `team_uuid` ON `workspaces`
WHEN OLD.team_uuid IS NOT NULL AND NEW.team_uuid IS NOT OLD.team_uuid
BEGIN
  SELECT RAISE(ABORT, 'team_uuid is immutable');
END;--> statement-breakpoint
-- A drive keeps its kind and workspace; a private drive keeps its agent.
CREATE TRIGGER `drives_identity_final` BEFORE UPDATE OF `workspace_id`, `kind`, `owner_agent_id` ON `drives`
WHEN NEW.workspace_id <> OLD.workspace_id OR NEW.kind <> OLD.kind OR (OLD.kind = 'private' AND NEW.owner_agent_id <> OLD.owner_agent_id)
BEGIN
  SELECT RAISE(ABORT, 'drive workspace, kind and private owner are immutable');
END;--> statement-breakpoint
-- A bucket row is written once: the pair of ids, the logical key and the physical name never change.
CREATE TRIGGER `drive_buckets_identity_on_insert` BEFORE INSERT ON `drive_buckets`
WHEN NEW.team_uuid IS NOT (SELECT team_uuid FROM workspaces WHERE id = NEW.workspace_id)
  OR NEW.logical_key <> NEW.team_uuid || '_' || NEW.bucket_uuid
BEGIN
  SELECT RAISE(ABORT, 'bucket identity must come from the workspace team UUID and the bucket id');
END;--> statement-breakpoint
CREATE TRIGGER `drive_buckets_identity_final` BEFORE UPDATE OF `workspace_id`, `drive_id`, `team_uuid`, `bucket_uuid`, `logical_key`, `physical_name` ON `drive_buckets`
BEGIN
  SELECT RAISE(ABORT, 'bucket identity is immutable');
END;--> statement-breakpoint
-- A node sits in a folder of its own drive and keeps its object key.
CREATE TRIGGER `drive_nodes_parent_on_insert` BEFORE INSERT ON `drive_nodes`
WHEN NEW.parent_id <> '' AND NOT EXISTS (SELECT 1 FROM drive_nodes WHERE id = NEW.parent_id AND drive_id = NEW.drive_id AND kind = 'folder')
BEGIN
  SELECT RAISE(ABORT, 'parent must be a folder of the same drive');
END;--> statement-breakpoint
CREATE TRIGGER `drive_nodes_identity_final` BEFORE UPDATE OF `workspace_id`, `drive_id`, `kind`, `object_key` ON `drive_nodes`
BEGIN
  SELECT RAISE(ABORT, 'node drive, kind and object key are immutable');
END;--> statement-breakpoint
-- A grant is for a Shared Drive, never for its owner, and names an agent or team of the same workspace.
CREATE TRIGGER `drive_grants_valid_on_insert` BEFORE INSERT ON `drive_grants`
WHEN NOT EXISTS (SELECT 1 FROM drives WHERE id = NEW.drive_id AND workspace_id = NEW.workspace_id AND kind = 'shared')
  OR (NEW.subject_type = 'agent' AND (EXISTS (SELECT 1 FROM drives WHERE id = NEW.drive_id AND owner_agent_id = NEW.subject_id)
    OR NOT EXISTS (SELECT 1 FROM agents WHERE id = NEW.subject_id AND workspace_id = NEW.workspace_id)))
  OR (NEW.subject_type = 'team' AND NOT EXISTS (SELECT 1 FROM agent_teams WHERE id = NEW.subject_id AND workspace_id = NEW.workspace_id))
BEGIN
  SELECT RAISE(ABORT, 'grant must name another agent or a team of the same workspace, on a shared drive');
END;--> statement-breakpoint
CREATE TRIGGER `drive_grants_identity_final` BEFORE UPDATE OF `workspace_id`, `drive_id`, `subject_type`, `subject_id` ON `drive_grants`
BEGIN
  SELECT RAISE(ABORT, 'grant subject is immutable; change the role or remove the grant');
END;
--> statement-breakpoint
-- Keys issued before Drive keep working for the agent's own drives: they get the new scope once.
UPDATE `api_keys` SET `scopes` = `scopes` || ' drive:self' WHERE (' ' || `scopes` || ' ') NOT LIKE '% drive:self %';
