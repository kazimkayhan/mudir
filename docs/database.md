# Mudir Database

## Source of truth

The Rust migrations in `src-tauri/src/lib.rs`, applied by `tauri-plugin-sql`, define the production schema.

Drizzle (`src/db/schema.ts`) mirrors that schema for TypeScript types only.

## Do not use `db:push` against production

`drizzle.config.ts` points at `.local/mudir-dev.db`, a dev file separate from the app's `mudir.db`.

Run `pnpm db:generate` only to refresh the Drizzle artifacts after you change `schema.ts`.

## Schema version

From migration 9 on, the `schema_meta` table stores the schema `version`. Restore reads it to reject a backup from a newer app version, and startup reads it to decide whether to take a pre-migration backup. `EXPECTED_SCHEMA_VERSION` in `lib.rs` must equal the newest migration, or `cargo test` fails.

## Location

Windows: `D:\MudirData\mudir.db` when D: is usable, otherwise `%APPDATA%\com.mudir\mudir.db`. Other OSes: the app config folder.

Once D: has been used, a `data-root-d-drive` marker in the app config folder records it. If D: is later unreachable, the app shows an error at startup instead of opening a second, empty database.

Before the SQL plugin applies pending migrations, startup copies the existing database to `<data folder>\backups\pre-migration-v<old version>-<timestamp>.db`, because some migrations drop tables (v25 drops the old invoice tables).

## Transactions

Multi-statement writes go through `runInTransaction`, which calls the Rust `db_tx_*` commands. They keep one `rusqlite` connection open for the whole transaction, and the first database load after a page reload rolls back any transaction a previous page left open. Do not send `BEGIN`/`COMMIT` through `tauri-plugin-sql`: its connection pool can run each statement on a different connection.

## Migration history

| Version | Description                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------- |
| 1 to 8  | Core tables (products, sales, purchases, expenses, audit)                                             |
| 9 to 24 | Settings, users, catalog pricing, customers, online orders, multi-currency, batches, import shipments |
| 25      | Drop legacy invoice tables                                                                            |
| 26      | Partial payments on sales (`balance_due`, `payment_status`)                                           |
| 27      | Afghani and dollar money: typed rate on sales, purchases and orders; line price currency and cost     |
| 28      | Owner recovery code (`users.recovery_code_hash`) for resetting a forgotten password                   |
| 29      | Customer province: copy the old city into `customers.province` where it is empty                      |

## Money and currencies

Mudir handles two currencies, afghani (`AFN`) and US dollar (`USD`). The app keeps no standing exchange rate: the cashier types the dollar rate on each transaction that involves dollars, and the transaction stores it.

- Every money row stores its own `currency_code` and an `exchange_rate`, which is the afghani value of one unit of that currency (1 for AFN, the typed rate for USD). `SUM(amount * exchange_rate)` is therefore always afghani, and reports convert each row at its own day's rate.
- `sales.usd_rate`, `purchases.usd_rate` and `online_orders.usd_rate` keep the typed rate even when the transaction itself is in afghani (for example, an afghani sale of a dollar-priced product).
- Each product has a `currency`. Its `sale_price` and `cost_price` are in that currency. Purchases convert the received cost into the product's currency before updating `cost_price` and batch costs.
- `sale_items.unit_price` is in the sale currency. `price_currency` and `original_unit_price` keep the product's own price at the time of sale. `unit_cost` freezes the cost per unit in the sale currency, so profit does not change when product costs change later.
- `payments.amount` is in the payment's own currency; `payments.applied_amount` is the part counted against the sale, in the sale currency. `purchase_payments.applied_amount` works the same way for supplier bills.
- Debts stay in their original currency. Customer and supplier balances are shown per currency, never added across currencies.
- Money math in TypeScript (`src/domain/money/currency.ts`) uses whole cents and a rate with at most 4 decimals, rounding half away from zero.
