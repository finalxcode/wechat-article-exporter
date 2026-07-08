ALTER TABLE `archived_articles` ADD `summary_status` varchar(32) DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD `learning_status` varchar(32) DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD `content_role` varchar(32) DEFAULT 'reference' NOT NULL;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD `lifecycle` varchar(32) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `archived_articles` ADD `tier` varchar(32) DEFAULT 'standard' NOT NULL;--> statement-breakpoint
CREATE INDEX `archived_articles_user_review_idx` ON `archived_articles` (`user_id`,`learning_status`,`tier`);