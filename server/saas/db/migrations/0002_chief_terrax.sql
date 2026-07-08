CREATE TABLE `user_feature_entitlements` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`feature_key` varchar(64) NOT NULL,
	`enabled` boolean NOT NULL,
	`reason` text,
	`granted_by` varchar(36),
	`expires_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_feature_entitlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_feature_entitlements_user_feature_idx` UNIQUE(`user_id`,`feature_key`)
);
--> statement-breakpoint
ALTER TABLE `user_feature_entitlements` ADD CONSTRAINT `user_feature_entitlements_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `user_feature_entitlements_feature_enabled_idx` ON `user_feature_entitlements` (`feature_key`,`enabled`);