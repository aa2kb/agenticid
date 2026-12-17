CREATE TABLE `item_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`item_kind` text NOT NULL,
	`item_ref` text NOT NULL,
	`parent_id` text,
	`author_type` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`edited_at` integer,
	`removed_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `item_comments_item` ON `item_comments` (`workspace_id`,`item_ref`,`created_at`);--> statement-breakpoint
CREATE INDEX `item_comments_author` ON `item_comments` (`workspace_id`,`author_type`,`author_id`,`created_at`);