# Mudir (مدیر)

Offline retail management for Afghan **فروشگاه** stores: in-store sales, online orders, inventory, purchases, expenses, and daily reports. The interface is Dari (fa-AF) only, right to left, and all amounts are in AFN.

## Features (v1.0)

- In-store sales (`/sales`, checkout tab): product search by name, split and partial payments, receipts headed «مدیر» with the total written out in Dari
- Online orders (`/sales`, orders tab): phone, WhatsApp and web orders that become a sale when fulfilled
- Products and inventory: prices, stock levels, product images and documents; every stock change is recorded as a movement in the same transaction as the sale or purchase
- Customers: optional on sales and orders, required when a sale is left partly unpaid
- Purchases, suppliers and import shipments: receive stock and spread freight, insurance and customs costs over the received lines
- Expenses: daily operating costs (there is no cash-session or shift tracking in v1.0)
- Reports and dashboard: sales by channel, a simple profit and loss, top products, receivables aging, and a per-product stock report (stock value at cost and sale price, 30-day sales, days of stock left, and out of stock, low, or slow-moving status) with CSV export
- Settings: backup and restore, Google Drive upload, recovery code
- Runs offline on a single Windows PC: SQLite through Tauri 2, no server

## Tech stack

- UI: Next.js 16 (static export), React 19, shadcn/ui, Tailwind CSS 4
- Desktop: Tauri 2 with `tauri-plugin-sql`; the Rust migrations define the schema
- Data flow: UI, then `src/bridge`, then `src/domain`, then SQLite

See [`docs/brand-book.md`](docs/brand-book.md) and [`docs/database.md`](docs/database.md).

## Prerequisites (Windows)

- Node.js 26 and [pnpm](https://pnpm.io/) (`pnpm install` refuses older Node)
- The [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/): Rust (MSVC), the Visual Studio C++ build tools, and WebView2

## Development

```shell
pnpm install
pnpm tauri dev
```

Next.js alone (browser preview, no SQLite):

```shell
pnpm dev:next
```

## Scripts

| Command            | Description                                |
| ------------------ | ------------------------------------------ |
| `pnpm tauri dev`   | Run Mudir in a Tauri window                |
| `pnpm tauri build` | Build the Windows installer                |
| `pnpm test`        | Vitest (domain, format, bridge SQL checks) |
| `pnpm lint`        | Biome check                                |
| `pnpm db:generate` | Refresh Drizzle artifacts from `schema.ts` |

Never run `pnpm db:push` against a real `mudir.db`. The Rust migrations in `src-tauri/src/lib.rs` own the schema.

## First run

1. Pick a theme, then create the account (name, email and password). Mudir has one account and no company or store profile.
2. Write down the recovery code that setup shows.
3. Sign in, add products, then sell from the checkout tab or record online orders.

A forgotten owner password is reset from the login screen with that recovery code («رمز را فراموش کرده‌اید؟»). Owners can make a new code in Settings.

## Backup and restore

Data lives in `D:\MudirData` when the PC has a usable D: drive, otherwise in the app's data folder. Daily backups go to the `backups` subfolder there. If this PC kept its data on D: and the drive is missing at startup, the app stops with an error and does not open a second, empty database. Before it applies schema migrations, it saves a `pre-migration-*.db` copy of the database in the same `backups` folder.

The backup in Settings uses SQLite's online backup API. Restore checks the schema version, saves a copy of the current database (`mudir.pre-restore-*.db`), replaces the database, and signs you out so you log in against the restored data.

## Releasing

Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, add a `CHANGELOG.md` entry, then push a tag (`git tag v1.0.1 && git push origin v1.0.1`). The `Release` workflow builds the installer and publishes it on GitHub Releases.

## License

MIT
