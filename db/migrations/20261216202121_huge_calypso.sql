CREATE TABLE `search_pdfs` (
	`node_id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`drive_id` text NOT NULL,
	`status` text NOT NULL,
	`ranges` text NOT NULL,
	`attempts` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`,`drive_id`) REFERENCES `drives`(`workspace_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `search_pdfs_drive` ON `search_pdfs` (`workspace_id`,`drive_id`);