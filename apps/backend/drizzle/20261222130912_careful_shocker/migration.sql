ALTER TABLE `food` ADD `name_key` text;--> statement-breakpoint
DROP INDEX IF EXISTS `food_name_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `food_name_key_idx` ON `food` (`name_key`);