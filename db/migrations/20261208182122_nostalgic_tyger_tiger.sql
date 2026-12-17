CREATE TABLE `api_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`hash` text NOT NULL,
	`prefix` text NOT NULL,
	`scopes` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer,
	`revoked_at` integer,
	FOREIGN KEY (`workspace_id`,`agent_id`) REFERENCES `agents`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_keys_hash_unique` ON `api_keys` (`hash`);--> statement-breakpoint
CREATE INDEX `api_keys_workspace_agent` ON `api_keys` (`workspace_id`,`agent_id`);--> statement-breakpoint
ALTER TABLE `agents` ADD `permissions` text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Reporting lines never loop. In the database so that two edits at the same moment cannot build a cycle.
CREATE TRIGGER `agents_manager_no_cycle` BEFORE UPDATE OF `manager_id` ON `agents`
WHEN NEW.manager_id IS NOT NULL AND NEW.manager_id <> NEW.id AND EXISTS (
  WITH RECURSIVE above(id) AS (
    SELECT NEW.manager_id
    UNION
    SELECT agents.manager_id FROM agents JOIN above ON agents.id = above.id WHERE agents.manager_id IS NOT NULL
  )
  SELECT 1 FROM above WHERE id = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'manager cycle');
END;
--> statement-breakpoint
-- Revocation is final. It also cancels a rotation that was under way: its transaction fails here as a whole.
CREATE TRIGGER `api_keys_revocation_final` BEFORE UPDATE OF `revoked_at` ON `api_keys`
WHEN OLD.revoked_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'key already revoked');
END;
