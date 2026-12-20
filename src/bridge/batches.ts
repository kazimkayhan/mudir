import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { loadAppDatabase } from "@/lib/app-db";

const batchRowSchema = z.object({
  expiry_date: z.string().nullable(),
  id: z.string(),
  lot_number: z.string().nullable(),
  notes: z.string().nullable(),
  product_id: z.string(),
  purchase_line_id: z.string().nullable(),
  qty_on_hand: z.coerce.number(),
  received_at: z.string(),
  serial_number: z.string().nullable(),
  status: z.string(),
  unit_cost: z.coerce.number(),
});

export type BatchRow = z.infer<typeof batchRowSchema>;

const BATCH_SELECT =
  "SELECT id, product_id, serial_number, lot_number, expiry_date, qty_on_hand, unit_cost, status, purchase_line_id, received_at, notes FROM inventory_batches";

export async function listBatches(productId?: string): Promise<BatchRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = productId
    ? await db.select<unknown>(
        `${BATCH_SELECT} WHERE product_id = $1 ORDER BY received_at`,
        [productId]
      )
    : await db.select<unknown>(`${BATCH_SELECT} ORDER BY received_at DESC`);
  return z.array(batchRowSchema).parse(raw);
}

export async function listExpiringBatches(
  withinDays: number
): Promise<BatchRow[]> {
  if (!isTauri()) {
    return [];
  }
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + withinDays);
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `${BATCH_SELECT} WHERE expiry_date IS NOT NULL AND expiry_date <= $1 AND qty_on_hand > 0 AND status = 'available' ORDER BY expiry_date`,
    [cutoff.toISOString().slice(0, 10)]
  );
  return z.array(batchRowSchema).parse(raw);
}
