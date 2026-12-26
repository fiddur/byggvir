CREATE TABLE `nutrition_food` (
	`id` text PRIMARY KEY,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`name` text NOT NULL,
	`name_en` text,
	`search_key` text NOT NULL,
	`version` text,
	`waste_percent` real,
	`nutrients` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nutrition_food_source_idx` ON `nutrition_food` (`source`,`source_id`);