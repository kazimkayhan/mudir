import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import type { ProductImportItemInput } from "@/domain/products/schemas";
import {
  productImportItemSchema,
  productUpdateSchema,
  productWriteSchema,
} from "@/domain/products/schemas";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";
import { adjustProductStock, productHasReferences } from "@/lib/stock";

export const productRowSchema = z.object({
  brand_id: z.string().nullable().optional(),
  category_id: z.string().nullable().optional(),
  condition: z.enum(["new", "used"]).default("new"),
  cost_price: z.coerce.number().default(0),
  country_of_origin: z.string().nullable().optional(),
  created_at: z.string(),
  currency: z.string().default("AFN"),
  default_duty_rate: z.coerce.number().nullable().optional(),
  description: z.string().nullable().optional(),
  hs_code: z.string().nullable().optional(),
  id: z.string(),
  is_active: z.coerce.number().default(1),
  manufacturer_id: z.string().nullable().optional(),
  min_sale_qty: z.coerce.number().default(1),
  model_number: z.string().nullable().optional(),
  name: z.string(),
  on_hand_qty: z.coerce.number(),
  product_type: z.string().default("consumable"),
  requires_license: z.coerce.number().default(0),
  sale_price: z.coerce.number().default(0),
  specs_json: z.string().nullable().optional(),
  tracking_mode: z.string().default("none"),
  unit_of_measure: z.string().default("piece"),
  warranty_months: z.coerce.number().nullable().optional(),
});

export type ProductRow = z.infer<typeof productRowSchema>;

const PRODUCT_SELECT = `SELECT id, name, on_hand_qty, sale_price, cost_price, currency, condition,
  is_active, created_at, product_type, category_id, brand_id, manufacturer_id, model_number,
  country_of_origin, tracking_mode, unit_of_measure, warranty_months, hs_code, default_duty_rate, description,
  specs_json, requires_license, min_sale_qty FROM products`;

const DEFAULT_CATALOG_INSERT_VALUES = (
  description: string | null | undefined
) =>
  [
    "consumable",
    null,
    null,
    null,
    null,
    null,
    "none",
    "piece",
    null,
    null,
    null,
    description ?? null,
    null,
    0,
    1,
  ] as const;

export async function listProducts(activeOnly = true): Promise<ProductRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const sql = activeOnly
    ? `${PRODUCT_SELECT} WHERE is_active = 1 ORDER BY name COLLATE NOCASE`
    : `${PRODUCT_SELECT} ORDER BY name COLLATE NOCASE`;
  const raw = await db.select<unknown>(sql);
  return z.array(productRowSchema).parse(raw);
}

export async function insertProduct(raw: unknown): Promise<{ id: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = productWriteSchema.parse(raw);
  const operatorId = await requireOperatorId();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const openingQty = input.opening_qty ?? 0;

  await runInTransaction(async (db) => {
    await db.execute(
      `INSERT INTO products (id, name, on_hand_qty, sale_price, cost_price, currency, condition,
        is_active, created_at, product_type, category_id, brand_id, manufacturer_id,
        model_number, country_of_origin, tracking_mode, unit_of_measure, warranty_months, hs_code,
        default_duty_rate, description, specs_json, requires_license, min_sale_qty)
       VALUES ($1, $2, 0, $3, $4, $5, $6, 1, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`,
      [
        id,
        input.name,
        input.sale_price,
        input.cost_price,
        input.currency,
        input.condition,
        now,
        ...DEFAULT_CATALOG_INSERT_VALUES(input.description),
      ]
    );
    if (openingQty > 0) {
      const movId = crypto.randomUUID();
      await db.execute(
        `INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at)
         VALUES ($1, $2, 'opening', $3, $4, $5, $6)`,
        [movId, id, openingQty, id, operatorId, now]
      );
      await adjustProductStock(db, id, openingQty);
    }
    await appendAuditLog(db, {
      action: "product.created",
      actorUserId: operatorId,
      entity: "product",
      entityId: id,
      payload: JSON.stringify({ name: input.name }),
    });
  });
  return { id };
}

export async function updateProduct(raw: unknown): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = productUpdateSchema.parse(raw);
  const operatorId = await requireOperatorId();
  // Changing the currency relabels the price numbers (e.g. a dollar price
  // typed in as afghani); the editor says so next to the field.
  const { currency } = input;

  await runInTransaction(async (db) => {
    await db.execute(
      `UPDATE products SET name = $1, sale_price = $2, cost_price = $3, currency = $4,
        condition = $5, description = $6 WHERE id = $7`,
      [
        input.name,
        input.sale_price,
        input.cost_price,
        currency,
        input.condition,
        input.description ?? null,
        input.id,
      ]
    );
    await appendAuditLog(db, {
      action: "product.updated",
      actorUserId: operatorId,
      entity: "product",
      entityId: input.id,
      payload: JSON.stringify({ name: input.name }),
    });
  });
}

export async function softDeleteProductById(id: string): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const operatorId = await requireOperatorId();
  await runInTransaction(async (db) => {
    const hasRefs = await productHasReferences(db, id);
    if (hasRefs) {
      throw new Error("products.deleteBlocked");
    }
    await db.execute("UPDATE products SET is_active = 0 WHERE id = $1", [id]);
    await appendAuditLog(db, {
      action: "product.deleted",
      actorUserId: operatorId,
      entity: "product",
      entityId: id,
    });
  });
}

export async function getProductById(id: string): Promise<ProductRow | null> {
  if (!isTauri()) {
    return null;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
  const rows = z.array(productRowSchema).parse(raw);
  return rows[0] ?? null;
}

export interface ProductImportResult {
  imported: number;
  /** Rows whose name repeats an earlier row of the same file: stock added to that product. */
  merged: number;
  skippedDuplicates: number;
  skippedInvalid: number;
}

export async function importProductsBatch(
  items: ProductImportItemInput[]
): Promise<ProductImportResult> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const operatorId = await requireOperatorId();
  const now = new Date().toISOString();
  let imported = 0;
  let merged = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;
  // Products created by this import, by normalised name. A stock report can
  // list the same name twice (e.g. two codes); those quantities belong to
  // one product, since Mudir has no product codes.
  const createdByName = new Map<string, string>();

  const addOpeningStock = async (
    db: Parameters<Parameters<typeof runInTransaction>[0]>[0],
    productId: string,
    qty: number
  ) => {
    if (qty <= 0) {
      return;
    }
    await db.execute(
      `INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at)
       VALUES ($1, $2, 'opening', $3, $4, $5, $6)`,
      [crypto.randomUUID(), productId, qty, productId, operatorId, now]
    );
    await adjustProductStock(db, productId, qty);
  };

  await runInTransaction(async (db) => {
    for (const raw of items) {
      let input: ProductImportItemInput;
      try {
        input = productImportItemSchema.parse(raw);
      } catch {
        skippedInvalid += 1;
        continue;
      }

      const nameKey = input.name.trim().toLowerCase();
      const sameFileProductId = createdByName.get(nameKey);
      if (sameFileProductId) {
        // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
        await addOpeningStock(db, sameFileProductId, input.opening_qty ?? 0);
        merged += 1;
        continue;
      }

      // A product that existed before this import is skipped, so
      // re-importing the same stock file does not add its stock twice.
      const dup = await db.select<unknown>(
        "SELECT id FROM products WHERE is_active = 1 AND lower(trim(name)) = lower(trim($1)) LIMIT 1",
        [input.name]
      );
      if (Array.isArray(dup) && dup.length > 0) {
        skippedDuplicates += 1;
        continue;
      }

      const id = crypto.randomUUID();

      await db.execute(
        `INSERT INTO products (id, name, on_hand_qty, sale_price, cost_price, currency, condition, is_active, created_at)
         VALUES ($1, $2, 0, $3, $4, $5, $6, 1, $7)`,
        [
          id,
          input.name,
          input.sale_price,
          input.cost_price,
          input.currency,
          input.condition,
          now,
        ]
      );

      createdByName.set(nameKey, id);
      await addOpeningStock(db, id, input.opening_qty ?? 0);

      await appendAuditLog(db, {
        action: "product.created",
        actorUserId: operatorId,
        entity: "product",
        entityId: id,
        payload: JSON.stringify({ name: input.name, source: "import" }),
      });
      imported += 1;
    }
  });

  return { imported, merged, skippedDuplicates, skippedInvalid };
}
