# Mudir (مدیر)

Offline retail management (POS) for Afghan **فروشگاه** stores: in-store sales, online orders, inventory, purchases, expenses, customers, and daily reports. Dari-only (fa-AF, RTL) UI. Sales, orders, purchases, and expenses are in AFN; products also have a currency field. Ships as a Windows desktop app.

## Stack

Next.js 16 (static export, React 19, React Compiler) + shadcn/ui + Tailwind CSS 4, packaged as a Tauri 2 desktop app. Data layer: UI → `src/bridge` → `src/domain` → SQLite via `tauri-plugin-sql`. Drizzle ORM (`src/db/schema.ts`) is a dev-only mirror of the schema; production schema is owned by Rust migrations in `src-tauri/src/lib.rs`. Tests with Vitest + Testing Library (happy-dom).

## Commands (pnpm, node 26, pnpm@10.33.0)

- `pnpm tauri dev` (alias `pnpm dev`) — run the app in a Tauri window with real SQLite; the primary dev loop
- `pnpm dev:next` — Next.js only in the browser, no SQLite/Tauri backend (UI-only preview)
- `pnpm tauri build` (alias `pnpm build`) — build the Windows installer
- `pnpm test` — Vitest (domain logic, formatting, bridge SQL checks)
- `pnpm lint` / `pnpm check` — Biome check via Ultracite
- `pnpm fix` / `pnpm format` — Biome fix via Ultracite
- `pnpm db:generate` — refresh the Drizzle dev-schema mirror from `src/db/schema.ts`
- `pnpm db:push` — **never** run against the real `mudir.db`; only for the local Drizzle dev mirror at `.local/mudir-dev.db`. Real schema changes go through Rust migrations in `src-tauri/src/lib.rs`
- `postinstall` runs `scripts/sync-pdf-worker.mjs` automatically after `pnpm install`

## Layout

- `src/app/` — Next.js App Router pages (one route per feature: `pos`, `orders`, `products`, `inventory`, `purchases`, `suppliers`, `customers`, `sales`, `finance`, `reports`, `dashboard`, `settings`, plus onboarding routes `welcome` → `setup` → `login`, and `reset-password`)
- `src/bridge/` — typed functions calling into Tauri/SQLite (one file per entity, e.g. `products.ts`, `sales.ts`, `orders.ts`); the only layer allowed to talk to the backend
- `src/domain/` — business logic per feature (auth, sales, purchases, inventory, finance, reports, onboarding, import/export, payments)
- `src/db/schema.ts` — Drizzle schema, dev-only mirror (see Commands)
- `src/components/ui/` — shadcn/ui primitives; `src/components/` also has `inventory/` and `onboarding/` feature components
- `src/i18n/` — `fa-AF.json` translation strings plus `t()` hooks (Dari is the only language; no locale switching)
- `src/lib/`, `src/hooks/`, `src/types/`, `src/styles/`, `src/assets/` — shared utilities, hooks, types, global CSS, static assets
- `src-tauri/` — Rust/Tauri backend: `src/lib.rs` (authoritative DB migrations), `backup.rs`, `google_drive.rs`, `db_tx.rs`; excluded from Biome linting
- `drizzle/` — generated SQL for the dev-only schema mirror
- `docs/` — `database.md`, `developer-setup.md` (first run, password recovery, OAuth setup, backup format), `brand-book.md`
- `scripts/` — installer asset generation, PDF worker sync

Path alias: `@/*` → `src/*`.

## Notes

- No network backend — this is an offline-first desktop app; all persistence is local SQLite through `tauri-plugin-sql`, and the Rust side in `src-tauri/src/lib.rs` is the source of truth for the schema, not Drizzle.
- No licensing or activation: the app opens straight to welcome, setup or login.
- Auth is one local email + password account (bcrypt, role `owner`) created during `/setup`, not an external identity provider. There are no other users, roles, or company/store profile; only the owner can sign in, and receipts are headed with the app name. A forgotten owner password is reset with the one-time recovery code shown at setup (`users.recovery_code_hash`, bcrypt); owners can make a new code in Settings.
- Transactions: always use `runInTransaction` (`src/lib/run-in-transaction.ts`). It runs on one sticky Rust-side SQLite connection (`src-tauri/src/db_tx.rs`); never issue `BEGIN`/`COMMIT` through `tauri-plugin-sql`, whose pool can put each statement on a different connection.
- `loadAppDatabase()` is cached for the session; call `closeAppDatabase()` before replacing the database file (restore).
- `EXPECTED_SCHEMA_VERSION` in `lib.rs` must match the newest migration (a Rust test enforces it).
- Optional Google Drive backup integration does OAuth via a local callback on `127.0.0.1:8765` — that port must be free when testing it.
- UI is RTL-aware (`components.json` has `rtl: true`); Dari is a first-class layout direction, not an afterthought.
- Biome only lints `src/**` and root config files — `src-tauri/` (Rust) and `drizzle/` (generated SQL) are excluded.

---

## Code standards (Ultracite/Biome)

This project uses [Ultracite](https://github.com/haydenbleasel/ultracite) (Biome preset) for linting/formatting — most style issues are auto-fixed by `pnpm fix`, so don't hand-fix things Biome already enforces (import order, hook deps, a11y attributes, `for...of` vs `.forEach`, etc.). Focus review effort on what Biome can't check:

1. **Business logic correctness** — especially money/currency math (AFN/USD conversion) and stock movement atomicity
2. **Meaningful naming** — functions, variables, and types
3. **Architecture** — keep the `UI → bridge → domain → SQLite` layering; don't call Tauri/SQLite directly from components or app routes
4. **Edge cases** — offline/local-first means no server to fall back on; handle SQLite errors and stale state explicitly
5. **UX & accessibility** — Dari + RTL correctness
6. **Docs** — comment non-obvious logic; update `docs/` when behavior it describes changes

Run `pnpm fix` before committing.

# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `pnpm exec ultracite fix`
- **Check for issues**: `pnpm exec ultracite check`
- **Diagnose setup**: `pnpm exec ultracite doctor`

Biome (the underlying engine) provides robust linting and formatting. Most issues are automatically fixable.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Write functions as arrow functions assigned to `const`, and define them above where they're used
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- When a hook dependency rule fires, first check whether the effect is needed, and whether adding the dependency changes when it runs
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- In JSX, work out a multi-way condition in a variable or helper above the `return`, not in a chain of ternaries

### Accessibility

- Use semantic HTML first; add ARIA only when no native element fits
- Provide meaningful alt text for images
- Use proper heading hierarchy
- Add labels for form inputs
- Make anything clickable a `<button>` or a link, so it works from the keyboard; don't add key handlers to a `<div>`
- Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting, and put braces around every `if` body, including a one-line guard
- Use a single ternary for a choice between two values. For three or more outcomes, use early returns or a lookup; never nest ternaries
- Group related code together and separate concerns
- Avoid import cycles; move shared code into a module both sides import
- Don't leave TODO or FIXME comments in new code. For an existing one, do the task, delete it if it's done, or leave it; never reword it to get past the linter

### Security

- Add `rel="noopener noreferrer"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops, unless the regex has the `g` or `y` flag (a shared one keeps its position between calls)
- Avoid barrel files (index files that only re-export other modules) inside an app; a package's entry point is fine
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**Next.js:**

- Use Next.js `<Image>` component for images
- Use `next/head` or App Router metadata API for head elements
- Use Server Components for async data fetching instead of async Client Components

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

**Solid/Svelte/Vue/Qwik:**

- Use `class` and `for` attributes (not `className` or `htmlFor`)

---

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome will catch most mechanical issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Add comments for complex logic, but prefer self-documenting code

---

Most formatting and common issues are automatically fixed by Biome. Run `pnpm exec ultracite fix` before committing to ensure compliance.
