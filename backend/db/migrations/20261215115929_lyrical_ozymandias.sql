-- void:allow-destructive
-- Not destructive: no table, column or row is dropped or deleted. Void's check matches the word DELETE in the triggers below (AFTER DELETE ON ...), which only queue a search update.
CREATE TABLE `search_items` (
	`index_id` text NOT NULL,
	`item_key` text NOT NULL,
	`item_id` text NOT NULL,
	`hash` text NOT NULL,
	`sent_at` integer NOT NULL,
	PRIMARY KEY(`index_id`, `item_key`),
	FOREIGN KEY (`index_id`) REFERENCES `search_indexes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `search_outbox` (
	`workspace_id` text NOT NULL,
	`source` text NOT NULL,
	`item_key` text NOT NULL,
	`seq` integer DEFAULT 1 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer DEFAULT 0 NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`workspace_id`, `source`, `item_key`)
);
--> statement-breakpoint
CREATE INDEX `search_outbox_due` ON `search_outbox` (`next_attempt_at`);--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `spec` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `fill_after` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `filled_at` integer;--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `sweep_after` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `swept_at` integer;--> statement-breakpoint
ALTER TABLE `search_indexes` ADD `verify_page` integer DEFAULT 0 NOT NULL;

--> statement-breakpoint
-- Direct indexing (docs/specs/2026-12-16-search-direct-indexing.md): every change to a searchable item queues the item in the
-- same transaction, but only where an index that is filled by direct indexing (signature `push-…`) exists. Elsewhere these
-- triggers do nothing, so the built-in matcher in production is not touched.
--> statement-breakpoint
CREATE TRIGGER `search_outbox_tasks_insert` AFTER INSERT ON `tasks`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'task__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_tasks_update` AFTER UPDATE ON `tasks`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'task__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_tasks_delete` AFTER DELETE ON `tasks`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'task__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_task_lists_insert` AFTER INSERT ON `task_lists`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'list__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_task_lists_update` AFTER UPDATE ON `task_lists`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'list__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_task_lists_delete` AFTER DELETE ON `task_lists`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'list__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_calendar_events_insert` AFTER INSERT ON `calendar_events`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'event__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_calendar_events_update` AFTER UPDATE ON `calendar_events`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'event__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_calendar_events_delete` AFTER DELETE ON `calendar_events`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'event__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_messages_insert` AFTER INSERT ON `messages`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'message__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_messages_update` AFTER UPDATE OF `subject`, `from_name`, `from_address`, `snippet` ON `messages`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'message__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_messages_delete` AFTER DELETE ON `messages`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'message__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_agents_insert` AFTER INSERT ON `agents`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'agent__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_agents_update` AFTER UPDATE OF `display_name`, `title`, `team`, `slug` ON `agents`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'agent__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_agents_delete` AFTER DELETE ON `agents`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'agent__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_databases_insert` AFTER INSERT ON `databases`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'database__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_databases_update` AFTER UPDATE ON `databases`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'records', 'database__' || NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_databases_delete` AFTER DELETE ON `databases`
WHEN EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'records' AND `source_id` = '' AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'records', 'database__' || OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_drive_nodes_insert` AFTER INSERT ON `drive_nodes`
WHEN NEW.`kind` = 'file' AND EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'drive' AND `source_id` = NEW.`drive_id` AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'drive:' || NEW.`drive_id`, NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_drive_nodes_update` AFTER UPDATE ON `drive_nodes`
WHEN NEW.`kind` = 'file' AND EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = NEW.`workspace_id` AND `kind` = 'drive' AND `source_id` = NEW.`drive_id` AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (NEW.`workspace_id`, 'drive:' || NEW.`drive_id`, NEW.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_drive_nodes_update_old` AFTER UPDATE ON `drive_nodes`
WHEN NEW.`drive_id` <> OLD.`drive_id` AND OLD.`kind` = 'file' AND EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'drive' AND `source_id` = OLD.`drive_id` AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'drive:' || OLD.`drive_id`, OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
--> statement-breakpoint
CREATE TRIGGER `search_outbox_drive_nodes_delete` AFTER DELETE ON `drive_nodes`
WHEN OLD.`kind` = 'file' AND EXISTS (SELECT 1 FROM `search_indexes` WHERE `workspace_id` = OLD.`workspace_id` AND `kind` = 'drive' AND `source_id` = OLD.`drive_id` AND `signature` LIKE 'push-%')
BEGIN
  INSERT INTO `search_outbox` (`workspace_id`, `source`, `item_key`, `seq`, `created_at`) VALUES (OLD.`workspace_id`, 'drive:' || OLD.`drive_id`, OLD.`id`, 1, CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT (`workspace_id`, `source`, `item_key`) DO UPDATE SET `seq` = `seq` + 1, `attempts` = 0, `next_attempt_at` = 0, `last_error` = '';
END;
