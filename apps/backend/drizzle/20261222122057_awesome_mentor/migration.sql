CREATE TABLE `account` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text,
	`role` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `api_token` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL UNIQUE,
	`created_at` text NOT NULL,
	`last_used_at` text,
	CONSTRAINT `fk_api_token_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `category` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL UNIQUE,
	`description` text DEFAULT '' NOT NULL,
	`show_on_front` integer DEFAULT true NOT NULL,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `challenge` (
	`challenge` text PRIMARY KEY,
	`purpose` text NOT NULL,
	`nonce` text,
	`account_id` text,
	`invite_token_hash` text,
	`name` text,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `food` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`source` text,
	`source_id` text,
	`g_per_dl` real,
	`g_per_piece` real
);
--> statement-breakpoint
CREATE TABLE `identity` (
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	`account_id` text NOT NULL,
	`email` text,
	`created_at` text NOT NULL,
	CONSTRAINT `identity_pk` PRIMARY KEY(`provider`, `subject`),
	CONSTRAINT `fk_identity_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `image` (
	`id` text PRIMARY KEY,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`created_by` text,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_image_created_by_account_id_fk` FOREIGN KEY (`created_by`) REFERENCES `account`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `ingredient` (
	`id` text PRIMARY KEY,
	`recipe_id` text NOT NULL,
	`position` integer NOT NULL,
	`is_header` integer DEFAULT false NOT NULL,
	`original_text` text NOT NULL,
	`amount` real,
	`amount_max` real,
	`unit` text,
	`food_id` text,
	`note` text,
	`base_ingredient_id` text,
	`sub_recipe_id` text,
	CONSTRAINT `fk_ingredient_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_ingredient_food_id_food_id_fk` FOREIGN KEY (`food_id`) REFERENCES `food`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_ingredient_base_ingredient_id_ingredient_id_fk` FOREIGN KEY (`base_ingredient_id`) REFERENCES `ingredient`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_ingredient_sub_recipe_id_recipe_id_fk` FOREIGN KEY (`sub_recipe_id`) REFERENCES `recipe`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `invite` (
	`id` text PRIMARY KEY,
	`token_hash` text NOT NULL UNIQUE,
	`role` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`used_by` text,
	CONSTRAINT `fk_invite_created_by_account_id_fk` FOREIGN KEY (`created_by`) REFERENCES `account`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_invite_used_by_account_id_fk` FOREIGN KEY (`used_by`) REFERENCES `account`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `passkey` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`credential_id` text NOT NULL UNIQUE,
	`public_key` text NOT NULL,
	`counter` integer DEFAULT 0 NOT NULL,
	`transports` text,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_passkey_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `rating` (
	`recipe_id` text NOT NULL,
	`account_id` text NOT NULL,
	`score` integer NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `rating_pk` PRIMARY KEY(`recipe_id`, `account_id`),
	CONSTRAINT `fk_rating_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_rating_account_id_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON DELETE CASCADE,
	CONSTRAINT "rating_score_check" CHECK("score" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE `recipe` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`servings` real,
	`servings_text` text,
	`prep_minutes` integer,
	`cook_minutes` integer,
	`source_url` text,
	`source_name` text,
	`is_public` integer DEFAULT false NOT NULL,
	`is_draft` integer DEFAULT false NOT NULL,
	`variant_of` text,
	`image_id` text,
	`legacy_ref` text UNIQUE,
	`created_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	CONSTRAINT `fk_recipe_variant_of_recipe_id_fk` FOREIGN KEY (`variant_of`) REFERENCES `recipe`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_recipe_image_id_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `image`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_recipe_created_by_account_id_fk` FOREIGN KEY (`created_by`) REFERENCES `account`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `recipe_category` (
	`recipe_id` text NOT NULL,
	`category_id` text NOT NULL,
	CONSTRAINT `recipe_category_pk` PRIMARY KEY(`recipe_id`, `category_id`),
	CONSTRAINT `fk_recipe_category_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_recipe_category_category_id_category_id_fk` FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `recipe_slug` (
	`slug` text PRIMARY KEY,
	`recipe_id` text NOT NULL,
	CONSTRAINT `fk_recipe_slug_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `recipe_tag` (
	`recipe_id` text NOT NULL,
	`tag_id` text NOT NULL,
	CONSTRAINT `recipe_tag_pk` PRIMARY KEY(`recipe_id`, `tag_id`),
	CONSTRAINT `fk_recipe_tag_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_recipe_tag_tag_id_tag_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `setting` (
	`key` text PRIMARY KEY,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `source_snapshot` (
	`recipe_id` text PRIMARY KEY,
	`url` text NOT NULL,
	`fetched_at` text NOT NULL,
	`html` text NOT NULL,
	`extracted` text NOT NULL,
	CONSTRAINT `fk_source_snapshot_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `step` (
	`id` text PRIMARY KEY,
	`recipe_id` text NOT NULL,
	`position` integer NOT NULL,
	`text` text NOT NULL,
	`minutes` integer,
	`base_step_id` text,
	CONSTRAINT `fk_step_recipe_id_recipe_id_fk` FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_step_base_step_id_step_id_fk` FOREIGN KEY (`base_step_id`) REFERENCES `step`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `step_ingredient` (
	`step_id` text NOT NULL,
	`ingredient_id` text NOT NULL,
	CONSTRAINT `step_ingredient_pk` PRIMARY KEY(`step_id`, `ingredient_id`),
	CONSTRAINT `fk_step_ingredient_step_id_step_id_fk` FOREIGN KEY (`step_id`) REFERENCES `step`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_step_ingredient_ingredient_id_ingredient_id_fk` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredient`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `tag` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE INDEX `api_token_account_idx` ON `api_token` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `food_name_idx` ON `food` (lower("name"));--> statement-breakpoint
CREATE INDEX `identity_account_idx` ON `identity` (`account_id`);--> statement-breakpoint
CREATE INDEX `ingredient_recipe_idx` ON `ingredient` (`recipe_id`,`position`);--> statement-breakpoint
CREATE INDEX `passkey_account_idx` ON `passkey` (`account_id`);--> statement-breakpoint
CREATE INDEX `recipe_variant_idx` ON `recipe` (`variant_of`);--> statement-breakpoint
CREATE INDEX `recipe_created_idx` ON `recipe` (`created_at`);--> statement-breakpoint
CREATE INDEX `step_recipe_idx` ON `step` (`recipe_id`,`position`);