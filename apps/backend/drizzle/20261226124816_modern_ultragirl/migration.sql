ALTER TABLE `food` ADD `nutrition_food_id` text;--> statement-breakpoint
ALTER TABLE `food` ADD `base_food_id` text;--> statement-breakpoint
ALTER TABLE `food` ADD `nutrition` text;--> statement-breakpoint
ALTER TABLE `food` ADD `not_counted` integer DEFAULT false NOT NULL;