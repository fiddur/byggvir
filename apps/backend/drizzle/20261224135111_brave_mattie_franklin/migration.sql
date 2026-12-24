CREATE TABLE `image_upload` (
	`id` text PRIMARY KEY,
	`token_hash` text NOT NULL UNIQUE,
	`account_id` text NOT NULL,
	`recipe_id` text,
	`expires_at` text NOT NULL,
	`claimed_at` text,
	`image_id` text,
	CONSTRAINT `fk_image_upload_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_image_upload_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_image_upload_image_id_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `image`(`id`) ON DELETE SET NULL
);
