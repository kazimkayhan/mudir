# Changelog

## Unreleased

### Added

- Customer, supplier and product dropdowns have a search box (name, phone or description), so long lists stay usable.
- Customer CSV import reads a `province` column, so an exported file imports back fully.
- Inventory report (Reports, «موجودی کالا» tab): stock, value at cost and sale price, 30-day sales, days of stock left and an out of stock, low or slow-moving status for every product, with CSV export.
- Reports period selector: 7, 30 or 90 days.
- Print button on the receipt after a sale (prints only the receipt, 80 mm wide).
- Purchases record how much was paid on delivery (defaults to the full amount), so cash purchases no longer show as supplier debt.
- Dashboard shows out-of-stock and low-stock counts, this month's expenses, and a large «فروش جدید» button.
- Forgotten owner password: setup shows a one-time recovery code to write down. «رمز را فراموش کرده‌اید؟» on the login screen takes that code and a new password, then shows a fresh code. A wrong password or a lockout also shows this link. Owners can make a new code in Settings («کد بازیابی رمز»); existing installs should do this once.
- Afghani and dollar handling. Each product is priced in its own currency. A sale can be paid in afghani, dollars or both, with change given in afghani. Purchases, supplier payments, customer payments, expenses, import shipments and online orders each take a currency. Any transaction involving dollars asks for that day's dollar rate (the last rate used is one click away) and saves it.

### Fixed

- Editing a customer erased their address and note; editing a supplier's name or phone on the purchases page erased their country and address.
- Dialogs taller than the screen (small laptops) now scroll inside the window, and wide dialogs (import, purchase details) open at their intended width.
- The daily automatic backup only ran once a store name was set; it now runs on every install.
- Dollar amounts were added to afghani amounts as if they were the same money. Reports now convert each sale, expense and cost at the rate saved on it.
- Net sales subtracted returned sales twice, so a returned sale lowered the total by its amount again.
- Expense and top-product reports covered all time while profit and loss covered 30 days; all now use the selected period.
- Expense categories showed their English keys («rent») in charts instead of Dari names.
- The Reports refresh button was labelled «در حال بارگذاری», so it always looked busy.
- The dashboard sales chart was titled 30 days but showed 14.
- Negative stock no longer lowers the stock value.
- Setup saved the owner's name as the store name, so receipts showed a person's name. Setup now asks for the store name.
- Expense amounts were labelled «قیمت فروش».
- Purchase quantity started at 0 and the error said «تعداد باید صفر یا بیشتر باشد».
- Two quick supplier payments could both pass the balance check; the check now runs inside the write transaction.
- Importing a product file with two rows of the same name kept only the first; the rows are now combined into one product and their stock added. The result message counts them.
- Dropdown search matched hidden record ids, so typing digits like «07» listed unrelated customers. It now searches only names, phones and descriptions, and treats Dari and English digits and Arabic «ي/ك» as the same.
- A dropdown whose chosen item was not in the list showed an empty box instead of its placeholder.
- Customer CSV files exported before the province change (with a `city` column) import their city as the province.
- In long dialogs the close button scrolled out of view; it now stays at the top, and opening a dialog puts the cursor in its first field.
- The customer dialog said «افزودن» when editing, and kept the previous error when reopened.
- Save buttons showed «در حال بارگذاری…» while saving; they now say «در حال ذخیره…».
- Phone fields open the number keypad on touch screens, the customer list search also finds province, and stock in the product dropdown shows Dari digits.

### Changed

- Customer debts, supplier debts and stock value show afghani and dollars separately. Debts stay in the currency they were made in.
- Checkout: the received amount follows the sale total, so a normal cash sale is scan, scan, «تکمیل فروش». Typing a smaller amount makes it a credit sale.
- Setup asks for the password twice and says to write it down, since an offline app cannot reset it by email.
- Money amounts drop «٫۰۰» when whole (۲۱ افغانی, not ۲۱٫۰۰ افغانی). The Dari decimal mark looks like a comma, so ۲۱٫۰۰ was read as 2100.
- Inventory report table: status is now the second column so it is never cut off; unit price columns removed (still in the CSV); «آخرین فروش» shows days ago, and for never-sold products how long ago they were added, which explains the بی‌فروش status; used products get a «کارکرده» badge; clearer column names; «کافی» status renamed «عادی».
- Removed the customer credit limit («سقف نسیه») from the customer form and the customer CSV export. The database column stays and is no longer read or written. Partly paid sales and collecting customer payments are unchanged.
- «گدام» is now only for correcting stock after a count: type the counted quantity, not a +/- difference. Buying and selling go through «خریدها» and «فروشات», which keep the supplier, cost and money records.
- Purchases page shows «ثبت خرید» first; supplier management moved below. Quantity and unit cost have visible labels, and the unit cost is filled from the product's last cost.
- Receipts show a short receipt number instead of the full id, and the thank-you line at the bottom.
- Reports overview redesigned: four headline numbers, one daily sales chart with Dari dates and amounts, and labelled bars instead of pie charts.
- Dari wording: «مدت بدهی مشتریان» instead of «سن بدهی مشتریان», «جواز» instead of «مجوز», «تغییر موجودی» instead of «حرکت», and other word-for-word translations replaced with everyday Afghan Dari.

### Removed

- Product barcode and product code: gone from the product form, checkout search, inventory report and product CSV. Products are found by name; importing a stock file matches existing products by name.
- Customer licence number and email, and the city field (replaced by a province field with the 34 provinces as suggestions; existing cities were copied into it). The customer form now has an address field.
- Supplier email, bank details and delivery time.
- Reference numbers everywhere: purchases, supplier payments, import shipments (listed by date and supplier instead) and the reference column of the stock changes table.
- The product file import no longer needs a Code column.
- Licensing: the activation screen, licence keys and expiry, the licence card in Settings, the expiry banner, the `issue-license` and `build:release` scripts, and the Rust licence check. The app opens straight to welcome, setup or login.
- Extra users and roles: Settings no longer adds cashiers, every menu item is shown, and only the owner account can sign in.
- Company and store profile: legal and trade name, import licence number, company email, website, store name, address, phone, logo, stamp and signature. Setup asks only for the account; receipts and the login screen show «مدیر». Backups no longer include the company folder.

## 1.0.0 — 2026-12-19

First stable release.

### Fixed

- **Production build failed** on TypeScript errors (duplicate `externalRef` field in online orders, missing `currency` on product import and suppliers). `pnpm tauri build` works again.
- **Product import crashed**: imported products were inserted with an empty currency into a required column.
- **Transactions could half-save** a sale, return or purchase. `tauri-plugin-sql` pools connections, so `BEGIN`/`COMMIT` could land on different connections. Writes now run on one sticky Rust-side connection (`db_tx_*`, ported from mudir-petroleum).
- **The database pool was re-opened on every query** and replaced the previous pool; it is now opened once per session.
- **Restoring a backup made by this version was refused** ("schema 26 is newer than v24"). The expected schema version now matches the newest migration, with a test to keep it that way.
- **App failed to start on PCs without a D: drive.** Data now falls back to the app data folder.
- **Restore** now closes the live connection first and signs the user out, so no stale screen writes over restored data.
- **Backup bundles with `../` paths** could write files outside the company folder (zip-slip). Those entries are now skipped.
- **Fractional prices** (e.g. 3 × 0.10) could leave a tiny phantom balance and mark a fully paid sale as partial. Sale totals, change and balance are rounded to cents.
- Editing a supplier no longer resets its currency.
- Missing English text for the lot-quantity mismatch error.

### Added

- Receipts in Dari show the total in words (Kabuli Dari, e.g. «دوصد و پنجاه افغانی»), ported from mudir-petroleum.
- Number fields accept Persian and Arabic-Indic digits and separators (۱۲٫۵, ۱٬۲۳۴).
- Password fields are always left-to-right.
- Release workflow: pushing a `v*` tag builds the Windows installer with the dev license disabled and publishes it.
- `pnpm build:release` for customer installers.

### Changed

- Window opens at 1280×800 (minimum 1024×640) instead of 800×600.
- Rust code formatted and lint-clean; Cargo package version aligned to 1.0.0.
- README, AGENTS.md and docs updated (login is email + password; no default PIN).
