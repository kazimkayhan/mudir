import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { loadAppDatabase } from "@/lib/app-db";

/**
 * The dollar rate typed on the most recent transaction, offered as a
 * one-click suggestion. Mudir keeps no standing rate: each transaction
 * saves the rate it was made at.
 */
export async function getLastUsdRate(): Promise<number | null> {
  if (!isTauri()) {
    return null;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT rate FROM (
       SELECT usd_rate AS rate, created_at FROM sales WHERE usd_rate IS NOT NULL
       UNION ALL
       SELECT usd_rate AS rate, created_at FROM purchases WHERE usd_rate IS NOT NULL
       UNION ALL
       SELECT exchange_rate AS rate, created_at FROM expenses WHERE currency_code = 'USD'
       UNION ALL
       SELECT exchange_rate AS rate, created_at FROM payments WHERE currency_code = 'USD'
       UNION ALL
       SELECT exchange_rate AS rate, created_at FROM purchase_payments WHERE currency_code = 'USD'
     )
     ORDER BY created_at DESC
     LIMIT 1`
  );
  const [row] = z.array(z.object({ rate: z.coerce.number() })).parse(raw);
  return row && row.rate > 0 ? row.rate : null;
}
