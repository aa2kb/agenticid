ALTER TABLE `agents` ADD `title` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `agents` ADD `team` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `agents` ADD `manager_id` text;--> statement-breakpoint
-- A manager is always another agent of the same workspace (isolation).
CREATE TRIGGER `agents_manager_on_insert` BEFORE INSERT ON `agents`
WHEN NEW.manager_id IS NOT NULL AND (NEW.manager_id = NEW.id OR NOT EXISTS (
  SELECT 1 FROM agents WHERE id = NEW.manager_id AND workspace_id = NEW.workspace_id
))
BEGIN
  SELECT RAISE(ABORT, 'manager must be another agent of the same workspace');
END;--> statement-breakpoint
CREATE TRIGGER `agents_manager_on_update` BEFORE UPDATE OF `manager_id`, `workspace_id` ON `agents`
WHEN NEW.manager_id IS NOT NULL AND (NEW.manager_id = NEW.id OR NOT EXISTS (
  SELECT 1 FROM agents WHERE id = NEW.manager_id AND workspace_id = NEW.workspace_id
))
BEGIN
  SELECT RAISE(ABORT, 'manager must be another agent of the same workspace');
END;
