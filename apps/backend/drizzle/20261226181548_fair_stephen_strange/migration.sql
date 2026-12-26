ALTER TABLE `oauth_code` ADD `read_only` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `oauth_grant` ADD `read_only` integer DEFAULT false NOT NULL;