ALTER TABLE `invite` ADD `multi_use` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `invite` ADD `use_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `invite` SET `use_count` = 1 WHERE `used_at` IS NOT NULL;--> statement-breakpoint
UPDATE `invite` SET `multi_use` = true WHERE `id` = (SELECT `id` FROM `invite` WHERE `role` = 'editor' ORDER BY `created_at` DESC LIMIT 1);
