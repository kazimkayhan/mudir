import type Database from "@tauri-apps/plugin-sql";

const FALLBACK_DB_URI = "sqlite:mudir.db";
/** Error key from Rust `ensure_data_root_available`. */
const DATA_DRIVE_MISSING = "storage.dataDriveMissing";

let databasePromise: Promise<Database> | null = null;
let orphanedTransactionsCleared = false;

async function openAppDatabase(): Promise<Database> {
  const { default: SqlDatabase } = await import("@tauri-apps/plugin-sql");
  const { invoke } = await import("@tauri-apps/api/core");
  if (!orphanedTransactionsCleared) {
    // First load in this webview session: nothing can be mid-transaction yet,
    // so any open transaction was left behind by a reload and holds the write lock.
    orphanedTransactionsCleared = true;
    await invoke("db_tx_abort_all").catch(() => undefined);
  }
  let preferredUri: string;
  try {
    preferredUri = await invoke<string>("get_database_uri");
  } catch (error: unknown) {
    // The store's data drive is missing: opening the fallback would show an
    // empty shop and split new sales from the real data.
    if (String(error).includes(DATA_DRIVE_MISSING)) {
      throw new Error(DATA_DRIVE_MISSING, { cause: error });
    }
    return SqlDatabase.load(FALLBACK_DB_URI);
  }
  return SqlDatabase.load(preferredUri);
}

/**
 * Shared handle to the app database (same URI as Rust `get_database_uri`).
 *
 * Loaded once per session: every `Database.load` in `tauri-plugin-sql` opens a
 * new connection pool and replaces the previous one, so loading per query
 * wastes connections and drops in-flight work.
 * Call only inside the Tauri webview; a plain browser `next dev` fails here.
 */
export function loadAppDatabase(): Promise<Database> {
  if (!databasePromise) {
    databasePromise = openAppDatabase().catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

/** Close the shared pool so restore can safely replace the database file. */
export async function closeAppDatabase(): Promise<void> {
  const pending = databasePromise;
  databasePromise = null;
  if (!pending) {
    return;
  }
  try {
    const db = await pending;
    await db.close();
  } catch {
    // Pool was never opened or is already closed.
  }
}

type SqlDb = Awaited<ReturnType<typeof loadAppDatabase>>;

/** `tauri-plugin-sql` may return one row or an array depending on the query. */
export async function selectRows<T>(
  db: SqlDb,
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  const raw = await db.select<T>(sql, params);
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw === null || raw === undefined) {
    return [];
  }
  return [raw];
}

export async function selectFirstRow<T>(
  db: SqlDb,
  sql: string,
  params?: unknown[]
): Promise<T | undefined> {
  return (await selectRows<T>(db, sql, params))[0];
}
