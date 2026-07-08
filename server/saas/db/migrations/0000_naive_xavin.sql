CREATE TABLE `app_sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`session_hash` varchar(128) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `app_sessions_session_hash_idx` UNIQUE(`session_hash`)
);
--> statement-breakpoint
CREATE TABLE `archived_articles` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`monitored_account_id` varchar(36),
	`fakeid` varchar(128) NOT NULL,
	`aid` varchar(128) NOT NULL,
	`url` text NOT NULL,
	`title` varchar(512) NOT NULL,
	`author` varchar(255),
	`digest` text,
	`cover_url` text,
	`publish_at` timestamp,
	`content_hash` varchar(128),
	`archive_status` varchar(32) NOT NULL DEFAULT 'pending',
	`failure_reason` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `archived_articles_id` PRIMARY KEY(`id`),
	CONSTRAINT `archived_articles_user_fakeid_aid_idx` UNIQUE(`user_id`,`fakeid`,`aid`)
);
--> statement-breakpoint
CREATE TABLE `article_contents` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`archived_article_id` varchar(36) NOT NULL,
	`raw_html_storage_key` text,
	`markdown_storage_key` text,
	`normalized_text` text,
	`resource_manifest_storage_key` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `article_contents_id` PRIMARY KEY(`id`),
	CONSTRAINT `article_contents_article_idx` UNIQUE(`archived_article_id`)
);
--> statement-breakpoint
CREATE TABLE `article_enrichments` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`archived_article_id` varchar(36) NOT NULL,
	`comments_storage_key` text,
	`metrics_json` json,
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`failure_reason` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `article_enrichments_id` PRIMARY KEY(`id`),
	CONSTRAINT `article_enrichments_article_idx` UNIQUE(`archived_article_id`)
);
--> statement-breakpoint
CREATE TABLE `knowledge_exports` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`scope_json` json,
	`article_count` int NOT NULL DEFAULT 0,
	`manifest_json` json,
	`artifact_storage_key` text,
	`failure_reason` text,
	`started_at` timestamp,
	`finished_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `knowledge_exports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `monitored_accounts` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`fakeid` varchar(128) NOT NULL,
	`nickname` varchar(255) NOT NULL,
	`alias` varchar(255),
	`service_type` int,
	`avatar` text,
	`source` varchar(32) NOT NULL DEFAULT 'search',
	`sync_enabled` boolean NOT NULL DEFAULT true,
	`last_synced_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `monitored_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `monitored_accounts_user_fakeid_idx` UNIQUE(`user_id`,`fakeid`)
);
--> statement-breakpoint
CREATE TABLE `sync_jobs` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`monitored_account_id` varchar(36),
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`new_count` int NOT NULL DEFAULT 0,
	`skipped_count` int NOT NULL DEFAULT 0,
	`failed_count` int NOT NULL DEFAULT 0,
	`failure_reason` text,
	`started_at` timestamp,
	`finished_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sync_jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`plan` varchar(32) NOT NULL DEFAULT 'free',
	`entitlement_status` varchar(32) NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_idx` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `wechat_sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`auth_key_hash` varchar(128) NOT NULL,
	`encrypted_payload` text NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`expires_at` timestamp,
	`last_validated_at` timestamp,
	`invalid_reason` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wechat_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `wechat_sessions_auth_key_hash_idx` UNIQUE(`auth_key_hash`)
);
--> statement-breakpoint
ALTER TABLE `app_sessions` ADD CONSTRAINT `app_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD CONSTRAINT `archived_articles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD CONSTRAINT `archived_articles_monitored_account_id_monitored_accounts_id_fk` FOREIGN KEY (`monitored_account_id`) REFERENCES `monitored_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_contents` ADD CONSTRAINT `article_contents_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_contents` ADD CONSTRAINT `article_contents_archived_article_id_archived_articles_id_fk` FOREIGN KEY (`archived_article_id`) REFERENCES `archived_articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_enrichments` ADD CONSTRAINT `article_enrichments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_enrichments` ADD CONSTRAINT `article_enrichments_archived_article_id_archived_articles_id_fk` FOREIGN KEY (`archived_article_id`) REFERENCES `archived_articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_exports` ADD CONSTRAINT `knowledge_exports_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `monitored_accounts` ADD CONSTRAINT `monitored_accounts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sync_jobs` ADD CONSTRAINT `sync_jobs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sync_jobs` ADD CONSTRAINT `sync_jobs_monitored_account_id_monitored_accounts_id_fk` FOREIGN KEY (`monitored_account_id`) REFERENCES `monitored_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `wechat_sessions` ADD CONSTRAINT `wechat_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `app_sessions_user_idx` ON `app_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `archived_articles_user_status_idx` ON `archived_articles` (`user_id`,`archive_status`);--> statement-breakpoint
CREATE INDEX `archived_articles_user_publish_idx` ON `archived_articles` (`user_id`,`publish_at`);--> statement-breakpoint
CREATE INDEX `article_contents_user_idx` ON `article_contents` (`user_id`);--> statement-breakpoint
CREATE INDEX `article_enrichments_user_idx` ON `article_enrichments` (`user_id`);--> statement-breakpoint
CREATE INDEX `knowledge_exports_user_status_idx` ON `knowledge_exports` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `monitored_accounts_user_idx` ON `monitored_accounts` (`user_id`);--> statement-breakpoint
CREATE INDEX `sync_jobs_user_status_idx` ON `sync_jobs` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `sync_jobs_account_idx` ON `sync_jobs` (`monitored_account_id`);--> statement-breakpoint
CREATE INDEX `wechat_sessions_user_idx` ON `wechat_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `wechat_sessions_status_idx` ON `wechat_sessions` (`status`);