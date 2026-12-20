import { z } from "zod";
import type { InventoryBatch } from "@/domain/inventory/batches";
import type { SaleBatchPick } from "@/lib/sale-batch-allocation";
import { batchRowToInventoryBatch } from "@/lib/sale-batch-allocation";

interface SaleTxDb {
  execute: (sql: string, params?: unknown[]) => Promise<unknown>;
  select: <T>(sql: string, params?: unknown[]) => Promise<T>;
}

const allocationRowsSchema = z.array(
  z.object({
    batch_id: z.string(),
    product_id: z.string(),
    quantity: z.coerce.number(),
  })
);

const batchRowsSchema = z.array(
  z.object({
    expiry_date: z.string().nullable(),
    id: z.string(),
    lot_number: z.string().nullable(),
    product_id: z.string(),
    purchase_line_id: z.string().nullable(),
    qty_on_hand: z.coerce.number(),
    received_at: z.string(),
    serial_number: z.string().nullable(),
    status: z.string(),
    unit_cost: z.coerce.number(),
  })
);

/**
 * Puts the batch quantities a sale consumed back into `inventory_batches`
 * (a depleted batch becomes available again). Call it inside the same
 * transaction that edits or returns the sale, so batch stock stays in step
 * with `products.on_hand_qty`.
 *
 * Returns the restored allocations grouped by product, so an edit can reuse
 * the same batches (serial and lot picks) for lines whose quantity is unchanged.
 */
export async function restoreSaleBatchAllocations(
  db: SaleTxDb,
  saleId: string
): Promise<Map<string, SaleBatchPick[]>> {
  const raw = await db.select<unknown>(
    `SELECT sib.batch_id, si.product_id, sib.quantity
     FROM sale_item_batches sib
     JOIN sale_items si ON si.id = sib.sale_item_id
     WHERE si.sale_id = $1`,
    [saleId]
  );
  const picksByProduct = new Map<string, SaleBatchPick[]>();
  for (const row of allocationRowsSchema.parse(raw)) {
    // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
    await db.execute(
      `UPDATE inventory_batches
       SET qty_on_hand = qty_on_hand + $1,
           status = CASE WHEN status = 'depleted' THEN 'available' ELSE status END
       WHERE id = $2`,
      [row.quantity, row.batch_id]
    );
    const picks = picksByProduct.get(row.product_id) ?? [];
    picks.push({ batchId: row.batch_id, quantity: row.quantity });
    picksByProduct.set(row.product_id, picks);
  }
  return picksByProduct;
}

/** Loads the available batches for the given products, for FIFO/FEFO picking. */
export async function loadAvailableBatches(
  db: SaleTxDb,
  productIds: string[]
): Promise<InventoryBatch[]> {
  if (productIds.length === 0) {
    return [];
  }
  const placeholders = productIds.map((_, i) => `$${i + 1}`).join(", ");
  const raw = await db.select<unknown>(
    `SELECT id, product_id, serial_number, lot_number, expiry_date, qty_on_hand, unit_cost, status, purchase_line_id, received_at
     FROM inventory_batches
     WHERE product_id IN (${placeholders}) AND status = 'available' AND qty_on_hand > 0`,
    productIds
  );
  return batchRowsSchema.parse(raw).map(batchRowToInventoryBatch);
}
