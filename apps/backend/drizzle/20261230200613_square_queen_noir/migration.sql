ALTER TABLE `oauth_grant` ADD `previous_refresh_hash` text;--> statement-breakpoint
CREATE INDEX `oauth_grant_previous_idx` ON `oauth_grant` (`previous_refresh_hash`);