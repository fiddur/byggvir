CREATE TABLE `step_image` (
	`step_id` text NOT NULL,
	`image_id` text NOT NULL,
	`position` integer NOT NULL,
	CONSTRAINT `step_image_pk` PRIMARY KEY(`step_id`, `image_id`),
	CONSTRAINT `fk_step_image_step_id_step_id_fk` FOREIGN KEY (`step_id`) REFERENCES `step`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_step_image_image_id_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `image`(`id`) ON DELETE CASCADE
);
