CREATE TABLE `cash_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`business_date` text NOT NULL,
	`opened_at` text NOT NULL,
	`opening_cents` integer NOT NULL,
	`closed_at` text,
	`cash_sales_cents` integer,
	`retiros_cents` integer,
	`expected_cents` integer,
	`counted_cents` integer,
	`difference_cents` integer,
	`updated_at` text NOT NULL,
	CONSTRAINT "cash_sessions_opening_check" CHECK(opening_cents >= 0)
);
--> statement-breakpoint
CREATE INDEX `cash_sessions_business_date_idx` ON `cash_sessions` (`business_date`);--> statement-breakpoint
CREATE INDEX `cash_sessions_closed_at_idx` ON `cash_sessions` (`closed_at`);--> statement-breakpoint
CREATE TABLE `comanda_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`comanda_id` text NOT NULL,
	`position` integer NOT NULL,
	`item_id` text NOT NULL,
	`item_kind` text NOT NULL,
	`item_name` text NOT NULL,
	`item_unit_cents` integer NOT NULL,
	`garnish_id` text,
	`garnish_name` text,
	`garnish_unit_cents` integer DEFAULT 0 NOT NULL,
	`quantity` integer NOT NULL,
	`line_total_cents` integer NOT NULL,
	FOREIGN KEY (`comanda_id`) REFERENCES `comandas`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`item_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`garnish_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "comanda_lines_kind_check" CHECK(item_kind in ('dish', 'drink')),
	CONSTRAINT "comanda_lines_quantity_check" CHECK(quantity between 1 and 99)
);
--> statement-breakpoint
CREATE INDEX `comanda_lines_comanda_id_idx` ON `comanda_lines` (`comanda_id`);--> statement-breakpoint
CREATE TABLE `comandas` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`number` integer NOT NULL,
	`business_date` text NOT NULL,
	`created_at` text NOT NULL,
	`payment_method` text NOT NULL,
	`total_cents` integer NOT NULL,
	`voided_at` text,
	`void_reason` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `cash_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "comandas_payment_check" CHECK(payment_method in ('efectivo', 'transferencia', 'tarjeta')),
	CONSTRAINT "comandas_total_check" CHECK(total_cents >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `comandas_session_number_unique` ON `comandas` (`session_id`,`number`);--> statement-breakpoint
CREATE INDEX `comandas_business_date_idx` ON `comandas` (`business_date`);--> statement-breakpoint
CREATE INDEX `comandas_created_at_idx` ON `comandas` (`created_at`);--> statement-breakpoint
CREATE TABLE `menu_items` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`price_cents` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "menu_items_kind_check" CHECK(kind in ('dish', 'garnish', 'drink')),
	CONSTRAINT "menu_items_price_check" CHECK(price_cents >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `menu_items_kind_name_key_unique` ON `menu_items` (`kind`,`name_key`);--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`next_attempt_at` text,
	CONSTRAINT "outbox_entity_check" CHECK(entity in ('cash_sessions', 'comandas', 'comanda_lines', 'retiros'))
);
--> statement-breakpoint
CREATE INDEX `outbox_next_attempt_at_idx` ON `outbox` (`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `retiros` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`business_date` text NOT NULL,
	`created_at` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`reason` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `cash_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "retiros_amount_check" CHECK(amount_cents > 0)
);
--> statement-breakpoint
CREATE INDEX `retiros_session_id_idx` ON `retiros` (`session_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
