CREATE TABLE `oauth_client` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`redirect_uris` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_code` (
	`code_hash` text PRIMARY KEY,
	`client_id` text NOT NULL,
	`client_name` text NOT NULL,
	`account_id` text NOT NULL,
	`redirect_uri` text NOT NULL,
	`code_challenge` text NOT NULL,
	`expires_at` text NOT NULL,
	CONSTRAINT `fk_oauth_code_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_grant` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`client_id` text NOT NULL,
	`client_name` text NOT NULL,
	`access_hash` text NOT NULL UNIQUE,
	`access_expires_at` text NOT NULL,
	`refresh_hash` text NOT NULL UNIQUE,
	`refresh_expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`last_used_at` text,
	CONSTRAINT `fk_oauth_grant_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `oauth_grant_account_idx` ON `oauth_grant` (`account_id`);