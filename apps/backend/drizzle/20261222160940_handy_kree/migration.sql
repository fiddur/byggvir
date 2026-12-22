CREATE TABLE `step_source` (
	`step_id` text NOT NULL,
	`source_step_id` text NOT NULL,
	CONSTRAINT `step_source_pk` PRIMARY KEY(`step_id`, `source_step_id`),
	CONSTRAINT `fk_step_source_step_id_step_id_fk` FOREIGN KEY (`step_id`) REFERENCES `step`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_step_source_source_step_id_step_id_fk` FOREIGN KEY (`source_step_id`) REFERENCES `step`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `step` ADD `summary` text;