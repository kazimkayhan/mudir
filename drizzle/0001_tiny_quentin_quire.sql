CREATE TABLE `audit_logs` (
	`action` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`payload` text
);
--> statement-breakpoint
CREATE TABLE `brands` (
	`country` text,
	`created_at` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`website` text
);
--> statement-breakpoint
CREATE TABLE `business_settings` (
	`address` text,
	`base_currency` text DEFAULT 'AFN' NOT NULL,
	`business_registration_number` text,
	`business_type` text DEFAULT 'importer_reseller' NOT NULL,
	`city` text,
	`default_locale` text DEFAULT 'fa-AF' NOT NULL,
	`default_payment_terms_days` integer DEFAULT 30 NOT NULL,
	`email` text,
	`id` text PRIMARY KEY NOT NULL,
	`import_license_number` text,
	`legal_name` text,
	`logo_path` text,
	`onboarding_completed` integer DEFAULT 0 NOT NULL,
	`phone` text,
	`province` text,
	`signature_path` text,
	`stamp_path` text,
	`store_name` text DEFAULT '' NOT NULL,
	`street_address` text,
	`trade_name` text,
	`updated_at` text NOT NULL,
	`usd_to_afn_rate` real DEFAULT 70 NOT NULL,
	`website` text
);
--> statement-breakpoint
CREATE TABLE `cash_sessions` (
	`closed_at` text,
	`closing_balance` real,
	`id` text PRIMARY KEY NOT NULL,
	`note` text,
	`opened_at` text NOT NULL,
	`opening_balance` real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`address` text,
	`business_name` text,
	`city` text,
	`contact_person` text,
	`created_at` text NOT NULL,
	`credit_limit` real,
	`customer_type` text DEFAULT 'other',
	`default_discount_pct` real DEFAULT 0 NOT NULL,
	`email` text,
	`id` text PRIMARY KEY NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`license_number` text,
	`name` text NOT NULL,
	`note` text,
	`payment_terms_days` integer,
	`phone` text,
	`preferred_currency` text DEFAULT 'AFN',
	`province` text,
	`specialty` text,
	`street_address` text,
	`tax_id` text
);
--> statement-breakpoint
CREATE TABLE `exchange_rates` (
	`effective_at` text NOT NULL,
	`from_currency` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`rate` real NOT NULL,
	`to_currency` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `expenses` (
	`amount` real NOT NULL,
	`category` text NOT NULL,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`note` text,
	`operator_id` text
);
--> statement-breakpoint
CREATE TABLE `import_shipment_payments` (
	`amount` real NOT NULL,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`import_shipment_id` text NOT NULL,
	`method` text DEFAULT 'bank_transfer' NOT NULL,
	`notes` text,
	`operator_id` text,
	`payment_date` text NOT NULL,
	`reference` text
);
--> statement-breakpoint
CREATE TABLE `import_shipments` (
	`arrival_date` text,
	`clearance_fees` real DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`customs_declaration_no` text,
	`customs_duty` real DEFAULT 0 NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`foreign_invoice_ref` text,
	`freight_cost` real DEFAULT 0 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`insurance_cost` real DEFAULT 0 NOT NULL,
	`notes` text,
	`origin_country` text,
	`other_costs` real DEFAULT 0 NOT NULL,
	`reference` text NOT NULL,
	`status` text DEFAULT 'in_transit' NOT NULL,
	`supplier_id` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `inventory_batches` (
	`expiry_date` text,
	`id` text PRIMARY KEY NOT NULL,
	`lot_number` text,
	`notes` text,
	`product_id` text NOT NULL,
	`purchase_line_id` text,
	`qty_on_hand` integer DEFAULT 0 NOT NULL,
	`received_at` text NOT NULL,
	`serial_number` text,
	`status` text DEFAULT 'available' NOT NULL,
	`unit_cost` real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `manufacturers` (
	`country` text,
	`created_at` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `online_order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`original_unit_price` real,
	`price_currency` text DEFAULT 'AFN' NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `online_orders` (
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`customer_id` text NOT NULL,
	`delivery_note` text,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`external_ref` text,
	`id` text PRIMARY KEY NOT NULL,
	`operator_id` text NOT NULL,
	`sale_id` text,
	`source` text NOT NULL,
	`status` text NOT NULL,
	`subtotal` real DEFAULT 0 NOT NULL,
	`total_amount` real DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`usd_rate` real
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`amount` real NOT NULL,
	`applied_amount` real,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`method` text DEFAULT 'cash' NOT NULL,
	`sale_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_categories` (
	`created_at` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name_en` text NOT NULL,
	`name_fa` text NOT NULL,
	`parent_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_documents` (
	`created_at` text NOT NULL,
	`doc_type` text NOT NULL,
	`file_path` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`title` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_images` (
	`created_at` text NOT NULL,
	`file_path` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_kit_items` (
	`component_product_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`kit_product_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_related` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`related_product_id` text NOT NULL,
	`relation_type` text DEFAULT 'accessory' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `purchase_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`purchase_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_cost` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `purchase_payments` (
	`amount` real NOT NULL,
	`applied_amount` real,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`method` text DEFAULT 'bank_transfer' NOT NULL,
	`notes` text,
	`operator_id` text,
	`payment_date` text NOT NULL,
	`purchase_id` text NOT NULL,
	`reference` text
);
--> statement-breakpoint
CREATE TABLE `purchases` (
	`amount_paid` real DEFAULT 0 NOT NULL,
	`balance_due` real DEFAULT 0 NOT NULL,
	`cashier_id` text NOT NULL,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`due_date` text,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`import_shipment_id` text,
	`notes` text,
	`operator_id` text,
	`reference` text,
	`status` text DEFAULT 'received' NOT NULL,
	`supplier_id` text,
	`supplier_invoice_ref` text,
	`total_cost` real NOT NULL,
	`usd_rate` real
);
--> statement-breakpoint
CREATE TABLE `sale_item_batches` (
	`batch_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`sale_item_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sale_items` (
	`id` text PRIMARY KEY NOT NULL,
	`original_unit_price` real,
	`price_currency` text DEFAULT 'AFN' NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`sale_id` text NOT NULL,
	`unit_cost` real,
	`unit_price` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sales` (
	`balance_due` real DEFAULT 0 NOT NULL,
	`cashier_id` text NOT NULL,
	`change_amount` real NOT NULL,
	`channel` text DEFAULT 'in_store' NOT NULL,
	`created_at` text NOT NULL,
	`currency_code` text DEFAULT 'AFN' NOT NULL,
	`customer_id` text,
	`discount_amount` real NOT NULL,
	`exchange_rate` real DEFAULT 1 NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`operator_id` text,
	`order_id` text,
	`paid_amount` real NOT NULL,
	`payment_status` text DEFAULT 'paid' NOT NULL,
	`returned_at` text,
	`subtotal` real NOT NULL,
	`tax_amount` real NOT NULL,
	`total_amount` real NOT NULL,
	`usd_rate` real
);
--> statement-breakpoint
CREATE TABLE `schema_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`batch_id` text,
	`created_at` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`operator_id` text,
	`product_id` text NOT NULL,
	`quantity_delta` integer NOT NULL,
	`ref_id` text NOT NULL,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`address` text,
	`bank_details` text,
	`country` text,
	`created_at` text NOT NULL,
	`currency` text DEFAULT 'AFN',
	`email` text,
	`id` text PRIMARY KEY NOT NULL,
	`lead_time_days` integer,
	`name` text NOT NULL,
	`phone` text
);
--> statement-breakpoint
CREATE TABLE `users` (
	`created_at` text NOT NULL,
	`email` text,
	`id` text PRIMARY KEY NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`last_login_at` text,
	`must_change_password` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`password_hash` text,
	`pin_hash` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `products` ADD `barcode` text;--> statement-breakpoint
ALTER TABLE `products` ADD `brand_id` text;--> statement-breakpoint
ALTER TABLE `products` ADD `category_id` text;--> statement-breakpoint
ALTER TABLE `products` ADD `condition` text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `cost_price` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `country_of_origin` text;--> statement-breakpoint
ALTER TABLE `products` ADD `currency` text DEFAULT 'AFN' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `default_duty_rate` real;--> statement-breakpoint
ALTER TABLE `products` ADD `description` text;--> statement-breakpoint
ALTER TABLE `products` ADD `hs_code` text;--> statement-breakpoint
ALTER TABLE `products` ADD `is_active` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `manufacturer_id` text;--> statement-breakpoint
ALTER TABLE `products` ADD `min_sale_qty` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `model_number` text;--> statement-breakpoint
ALTER TABLE `products` ADD `product_type` text DEFAULT 'consumable' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `requires_license` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `sale_price` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `specs_json` text;--> statement-breakpoint
ALTER TABLE `products` ADD `tracking_mode` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `unit_of_measure` text DEFAULT 'piece' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `warranty_months` integer;