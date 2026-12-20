import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import {
  stockCountSchema,
  stockMovementTypeSchema,
} from "@/domain/inventory/schemas";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";
import { adjustProductStock } from "@/lib/stock";

const movementRowSchema = z.object({
  created_at: z.string(),
  id: z.string(),
  product_id: z.string(),
  product_name: z.string().nullable(),
  quantity_delta: z.coerce.number().int(),
  ref_id: z.string(),
  type: stockMovementTypeSchema,
});

export type StockMovementListRow = z.infer<typeof movementRowSchema>;

/**
 * Sets a product's stock to the quantity counted on the shelf. The difference
 * is worked out inside the transaction, so a sale made while the owner was
 * counting is not overwritten. Returns the change that was recorded.
 */
export async function recordStockCount(raw: unknown): Promise<number> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = stockCountSchema.parse(raw);
  const operatorId = await requireOperatorId();
  let delta = 0;

  await runInTransaction(async (db) => {
    const rows = z
      .array(z.object({ on_hand_qty: z.coerce.number().int() }))
      .parse(
        await db.select<unknown>(
          "SELECT on_hand_qty FROM products WHERE id = $1 AND is_active = 1",
          [input.product_id]
        )
      );
    const [product] = rows;
    if (!product) {
      throw new Error("validation.productNotFound");
    }
    delta = input.counted_qty - product.on_hand_qty;
    if (delta === 0) {
      throw new Error("validation.stockCountUnchanged");
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      "INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at) VALUES ($1, $2, 'adjustment', $3, $4, $5, $6)",
      [id, input.product_id, delta, `count-${id}`, operatorId, now]
    );
    await adjustProductStock(db, input.product_id, delta);
    await appendAuditLog(db, {
      action: "stock.count",
      actorUserId: operatorId,
      entity: "stock_movement",
      entityId: id,
      payload: JSON.stringify({
        counted: input.counted_qty,
        delta,
        product_id: input.product_id,
      }),
    });
  });
  return delta;
}

export async function listStockMovements(
  limit = 200
): Promise<StockMovementListRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT m.id, m.product_id, p.name AS product_name, m.type, m.quantity_delta, m.ref_id, m.created_at
     FROM stock_movements m
     LEFT JOIN products p ON p.id = m.product_id
     ORDER BY m.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return z.array(movementRowSchema).parse(raw);
}
