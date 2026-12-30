CREATE TABLE `workspace_address_changes` (
	`previous` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`slug` text NOT NULL,
	`changed_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workspace_changes_by_time` ON `workspace_address_changes` (`workspace_id`,`changed_at`);--> statement-breakpoint
CREATE TABLE `workspace_branding` (
	`workspace_id` text PRIMARY KEY NOT NULL,
	`public_header` integer DEFAULT true NOT NULL,
	`accent` text DEFAULT '#2563eb' NOT NULL,
	`header_background` text DEFAULT '#18181b' NOT NULL,
	`header_text` text DEFAULT '#ffffff' NOT NULL,
	`logo_token` text,
	`logo` text,
	`revision` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_branding_logo_token_unique` ON `workspace_branding` (`logo_token`);--> statement-breakpoint
CREATE TABLE `workspace_reservations` (
	`slug` text PRIMARY KEY NOT NULL
);

--> statement-breakpoint
CREATE TRIGGER workspace_reserved_insert BEFORE INSERT ON workspaces
WHEN EXISTS (SELECT 1 FROM workspace_address_changes WHERE previous = NEW.slug)
  OR EXISTS (SELECT 1 FROM workspace_reservations WHERE slug = NEW.slug)
BEGIN
  SELECT RAISE(ABORT, 'reserved address');
END;
--> statement-breakpoint
CREATE TRIGGER workspace_change_address BEFORE INSERT ON workspace_address_changes
BEGIN
  SELECT RAISE(ABORT, 'address changed') WHERE NOT EXISTS (
    SELECT 1 FROM workspaces WHERE id = NEW.workspace_id AND status = 'active' AND slug = NEW.previous
  ) OR NEW.slug = NEW.previous;
  SELECT RAISE(ABORT, 'address cooling down') WHERE EXISTS (
    SELECT 1 FROM workspace_address_changes WHERE workspace_id = NEW.workspace_id AND changed_at > NEW.changed_at - 86400000
  );
  SELECT RAISE(ABORT, 'reserved address') WHERE EXISTS (
    SELECT 1 FROM workspace_address_changes WHERE previous = NEW.slug
  ) OR EXISTS (SELECT 1 FROM workspace_reservations WHERE slug = NEW.slug);
  UPDATE workspaces SET slug = NEW.slug WHERE id = NEW.workspace_id;
  UPDATE mailboxes SET address = substr(address, 1, instr(address, '@') - length(NEW.previous) - 1) || NEW.slug || substr(address, instr(address, '@'))
    WHERE workspace_id = NEW.workspace_id AND substr(address, instr(address, '@') - length(NEW.previous) - 1, length(NEW.previous) + 1) = '.' || NEW.previous;
END;
