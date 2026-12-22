CREATE TABLE `device_link` (
	`account_id` text PRIMARY KEY,
	`token_hash` text NOT NULL UNIQUE,
	`expires_at` text NOT NULL,
	CONSTRAINT `fk_device_link_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
