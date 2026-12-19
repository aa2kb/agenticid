ALTER TABLE `calendar_guests` ADD `rsvp_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_guests_rsvp_token` ON `calendar_guests` (`rsvp_token`);