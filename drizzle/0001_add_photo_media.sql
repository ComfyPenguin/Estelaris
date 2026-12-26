CREATE TABLE `photo_media` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text,
	`caption` text,
	`r2_key` text NOT NULL,
	`thumb_r2_key` text,
	`mime_type` text NOT NULL,
	`width` integer,
	`height` integer,
	`size_bytes` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `photo_media_r2_key_unique` ON `photo_media` (`r2_key`);--> statement-breakpoint
CREATE INDEX `idx_photo_media_photo_order` ON `photo_media` (`photo_id`,`sort_order`);