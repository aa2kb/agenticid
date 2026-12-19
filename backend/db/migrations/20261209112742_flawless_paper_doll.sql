ALTER TABLE `messages` ADD `direction` text DEFAULT 'in' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `thread_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `to_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `cc_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `references_header` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `provider_message_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `messages_workspace_agent_thread` ON `messages` (`workspace_id`,`agent_id`,`thread_id`);
--> statement-breakpoint
UPDATE `messages` SET `thread_id` = `id` WHERE `thread_id` = '';
