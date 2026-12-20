import { invoke } from "@tauri-apps/api/core";
import { loadAppDatabase } from "@/lib/app-db";

type AppDb = Awaited<ReturnType<typeof loadAppDatabase>>;

interface TxExecuteResult {
  lastInsertId: number;
  rowsAffected: number;
}

/**
 * Atomic writes on one sticky SQLite connection (Rust `db_tx_*` commands,
 * ported from mudir-petroleum).
 *
 * `tauri-plugin-sql` pools connections, so `BEGIN`/`COMMIT` via `db.execute`
 * can land on different connections and fail with:
 * "cannot commit - no transaction is active".
 */
export async function runInTransaction(
  steps: (db: AppDb) => Promise<void>
): Promise<void> {
  // The plugin connection runs the schema migrations; make sure that has
  // happened before the separate transaction connection touches the file.
  await loadAppDatabase();
  const txId = await invoke<string>("db_tx_begin");
  const db = {
    async execute(
      query: string,
      bindValues?: unknown[]
    ): Promise<TxExecuteResult> {
      const result = await invoke<TxExecuteResult>("db_tx_execute", {
        query,
        txId,
        values: bindValues ?? [],
      });
      return {
        lastInsertId: result.lastInsertId,
        rowsAffected: result.rowsAffected,
      };
    },
    select<T>(query: string, bindValues?: unknown[]): Promise<T> {
      return invoke<T>("db_tx_select", {
        query,
        txId,
        values: bindValues ?? [],
      });
    },
  } as AppDb;

  try {
    await steps(db);
    await invoke("db_tx_commit", { txId });
  } catch (error) {
    try {
      await invoke("db_tx_rollback", { txId });
    } catch {
      /* ignore rollback errors */
    }
    throw error;
  }
}
