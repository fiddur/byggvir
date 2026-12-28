CREATE TABLE `grotti_attempt` (
	`state` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`address` text NOT NULL,
	`issuer` text NOT NULL,
	`client_id` text NOT NULL,
	`code_verifier` text NOT NULL,
	`back` text,
	`expires_at` text NOT NULL,
	CONSTRAINT `fk_grotti_attempt_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `grotti_connection` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL UNIQUE,
	`address` text NOT NULL,
	`client_id` text NOT NULL,
	`name` text NOT NULL,
	`rights` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`access_expires_at` text NOT NULL,
	`connected_at` text NOT NULL,
	CONSTRAINT `fk_grotti_connection_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
