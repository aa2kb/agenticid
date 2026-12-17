CREATE TABLE `database_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`database_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text NOT NULL,
	`table_key` text DEFAULT '' NOT NULL,
	`record_id` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `database_events_actor` ON `database_events` (`workspace_id`,`actor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `database_events_database` ON `database_events` (`workspace_id`,`database_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `database_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`database_id` text NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text NOT NULL,
	`role` text NOT NULL,
	`granted_by_agent_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`database_id`) REFERENCES `databases`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `database_grants_subject` ON `database_grants` (`database_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE INDEX `database_grants_workspace_subject` ON `database_grants` (`workspace_id`,`subject_type`,`subject_id`);--> statement-breakpoint
CREATE TABLE `database_instances` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`database_id` text NOT NULL,
	`team_uuid` text NOT NULL,
	`instance_uuid` text NOT NULL,
	`logical_key` text NOT NULL,
	`physical_name` text NOT NULL,
	`d1_uuid` text,
	`status` text DEFAULT 'provisioning' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`size_bytes` integer,
	`size_measured_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ready_at` integer,
	FOREIGN KEY (`workspace_id`,`database_id`) REFERENCES `databases`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `database_instances_database_id_unique` ON `database_instances` (`database_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `database_instances_logical_key_unique` ON `database_instances` (`logical_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `database_instances_physical_name_unique` ON `database_instances` (`physical_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `database_instances_ids` ON `database_instances` (`team_uuid`,`instance_uuid`);--> statement-breakpoint
CREATE TABLE `databases` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`team_id` text,
	`scope_key` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`creator_agent_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`creator_agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `databases_workspace_id` ON `databases` (`workspace_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `databases_scope_name` ON `databases` (`workspace_id`,`scope_key`,`name_key`) WHERE "databases"."status" = 'active';--> statement-breakpoint
CREATE INDEX `databases_workspace_status` ON `databases` (`workspace_id`,`status`);--> statement-breakpoint
-- A database keeps its workspace, its owning team and its creator.
CREATE TRIGGER `databases_identity_final` BEFORE UPDATE OF `workspace_id`, `team_id`, `scope_key`, `creator_agent_id` ON `databases`
WHEN NEW.workspace_id <> OLD.workspace_id OR NEW.team_id IS NOT OLD.team_id OR NEW.scope_key <> OLD.scope_key OR NEW.creator_agent_id <> OLD.creator_agent_id
BEGIN
  SELECT RAISE(ABORT, 'database workspace, team and creator are immutable');
END;--> statement-breakpoint
-- The D1 identity is written once from the workspace team UUID and the instance id, and never changes. d1_uuid is filled once.
CREATE TRIGGER `database_instances_identity_on_insert` BEFORE INSERT ON `database_instances`
WHEN NEW.team_uuid IS NOT (SELECT team_uuid FROM workspaces WHERE id = NEW.workspace_id)
  OR NEW.logical_key <> NEW.team_uuid || '_' || NEW.instance_uuid
BEGIN
  SELECT RAISE(ABORT, 'database identity must come from the workspace team UUID and the instance id');
END;--> statement-breakpoint
CREATE TRIGGER `database_instances_identity_final` BEFORE UPDATE OF `workspace_id`, `database_id`, `team_uuid`, `instance_uuid`, `logical_key`, `physical_name` ON `database_instances`
BEGIN
  SELECT RAISE(ABORT, 'database identity is immutable');
END;--> statement-breakpoint
CREATE TRIGGER `database_instances_d1_uuid_final` BEFORE UPDATE OF `d1_uuid` ON `database_instances`
WHEN OLD.d1_uuid IS NOT NULL AND NEW.d1_uuid IS NOT OLD.d1_uuid
BEGIN
  SELECT RAISE(ABORT, 'd1_uuid is immutable');
END;--> statement-breakpoint
-- A grant never changes its database or subject, and a database never loses its last owner.
CREATE TRIGGER `database_grants_identity_final` BEFORE UPDATE OF `workspace_id`, `database_id`, `subject_type`, `subject_id` ON `database_grants`
BEGIN
  SELECT RAISE(ABORT, 'grant database and subject are immutable');
END;--> statement-breakpoint
CREATE TRIGGER `database_grants_last_owner_update` BEFORE UPDATE OF `role` ON `database_grants`
WHEN OLD.role = 'owner' AND NEW.role <> 'owner' AND NOT EXISTS (SELECT 1 FROM database_grants WHERE database_id = OLD.database_id AND role = 'owner' AND id <> OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'last_owner');
END;--> statement-breakpoint
CREATE TRIGGER `database_grants_last_owner_delete` BEFORE DELETE ON `database_grants`
WHEN OLD.role = 'owner' AND NOT EXISTS (SELECT 1 FROM database_grants WHERE database_id = OLD.database_id AND role = 'owner' AND id <> OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'last_owner');
END;
