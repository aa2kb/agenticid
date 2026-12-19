ALTER TABLE `agents` ADD `role` text DEFAULT 'agent' NOT NULL;--> statement-breakpoint
ALTER TABLE `api_keys` ADD `name` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TRIGGER api_keys_binding_fixed BEFORE UPDATE OF agent_id, workspace_id ON api_keys
WHEN NEW.agent_id <> OLD.agent_id OR NEW.workspace_id <> OLD.workspace_id
BEGIN
  SELECT RAISE(ABORT, 'key binding is permanent');
END;
