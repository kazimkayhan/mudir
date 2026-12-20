import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import {
  getImportShipment,
  shipmentTotalCosts,
} from "@/bridge/import-shipments";
import { requireOperatorId } from "@/bridge/users";
import { applyLandedCostsToLines } from "@/domain/import/landed-cost";
import type { CurrencyCode } from "@/domain/money/currency";
import {
  afnPerUnit,
  convertMoney,
  needsUsdRate,
  parseCurrency,
  RATE_REQUIRED_ERROR,
  sumMoney,
} from "@/domain/money/currency";
import {
  purchaseLinesTotalCost,
  recordPurchaseSchema,
} from "@/domain/purchases/schemas";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { roundMoney } from "@/lib/format";
import { createBatchesForPurchaseLine } from "@/lib/purchase-receive";
import { runInTransaction } from "@/lib/run-in-transaction";
import { adjustProductStock } from "@/lib/stock";

const purchaseRowSchema = z.object({
  amount_paid: z.coerce.number().optional().default(0),
  balance_due: z.coerce.number().optional().default(0),
  cashier_id: z.string(),
  created_at: z.string(),
  currency_code: z.string(),
  exchange_rate: z.coerce.number(),
  id: z.string(),
  notes: z.string().nullable(),
  operator_id: z.string().nullable(),
  reference: z.string().nullable(),
  supplier_id: z.string().nullable(),
  supplier_name: z.string().nullable().optional(),
  total_cost: z.coerce.number(),
  usd_rate: z.coerce.number().nullable().optional(),
});

export type PurchaseRow = z.infer<typeof purchaseRowSchema>;

export async function listPurchases(limit = 100): Promise<PurchaseRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT p.id, p.supplier_id, s.name AS supplier_name, p.reference, p.total_cost, p.amount_paid, p.balance_due, p.notes, p.cashier_id, p.operator_id, p.currency_code, p.exchange_rate, p.usd_rate, p.created_at
     FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
     ORDER BY p.created_at DESC LIMIT $1`,
    [limit]
  );
  return z.array(purchaseRowSchema).parse(raw);
}

export async function getPurchaseDetail(purchaseId: string): Promise<{
  purchase: PurchaseRow;
  lines: {
    id: string;
    product_id: string;
    product_name: string | null;
    quantity: number;
    unit_cost: number;
  }[];
} | null> {
  if (!isTauri()) {
    return null;
  }
  const db = await loadAppDatabase();
  const pRaw = await db.select<unknown>(
    `SELECT p.id, p.supplier_id, s.name AS supplier_name, p.reference, p.total_cost, p.amount_paid, p.balance_due, p.notes, p.cashier_id, p.operator_id, p.currency_code, p.exchange_rate, p.usd_rate, p.created_at
     FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = $1`,
    [purchaseId]
  );
  const purchases = z.array(purchaseRowSchema).parse(pRaw);
  const [purchase] = purchases;
  if (!purchase) {
    return null;
  }
  const linesRaw = await db.select<unknown>(
    `SELECT pl.id, pl.product_id, pr.name AS product_name, pl.quantity, pl.unit_cost
     FROM purchase_lines pl LEFT JOIN products pr ON pr.id = pl.product_id WHERE pl.purchase_id = $1`,
    [purchaseId]
  );
  const lines = z
    .array(
      z.object({
        id: z.string(),
        product_id: z.string(),
        product_name: z.string().nullable(),
        quantity: z.coerce.number(),
        unit_cost: z.coerce.number(),
      })
    )
    .parse(linesRaw);
  return { lines, purchase };
}

/** Cash handed over when the goods arrived, saved as the purchase's first payment. */
const recordPaidOnReceipt = async (
  db: { execute: (query: string, values?: unknown[]) => Promise<unknown> },
  payment: {
    amount: number;
    currencyCode: string;
    exchangeRate: number;
    now: string;
    operatorId: string;
    purchaseId: string;
  }
): Promise<void> => {
  if (payment.amount <= 0) {
    return;
  }
  await db.execute(
    `INSERT INTO purchase_payments (id, purchase_id, amount, applied_amount, currency_code, exchange_rate, method, payment_date, reference, notes, operator_id, created_at)
     VALUES ($1, $2, $3, $3, $4, $5, 'cash', $6, NULL, NULL, $7, $6)`,
    [
      crypto.randomUUID(),
      payment.purchaseId,
      payment.amount,
      payment.currencyCode,
      payment.exchangeRate,
      payment.now,
      payment.operatorId,
    ]
  );
};

/**
 * Tracking mode and price currency of each received product (all must be
 * active). Costs are converted into each product's currency, so any dollar
 * on the bill or on a product needs the purchase's rate.
 */
async function loadPurchaseProducts(
  db: Awaited<ReturnType<typeof loadAppDatabase>>,
  productIds: string[],
  money: { purchaseCurrency: CurrencyCode; usdRate: number | null }
): Promise<{
  currencyByProduct: Map<string, CurrencyCode>;
  trackingByProduct: Map<string, string>;
}> {
  const placeholders = productIds.map((_, i) => `$${i + 1}`).join(", ");
  const prodRows = await db.select<unknown>(
    `SELECT id, tracking_mode, currency FROM products WHERE id IN (${placeholders}) AND is_active = 1`,
    productIds
  );
  const products = z
    .array(
      z.object({
        currency: z.string().nullable(),
        id: z.string(),
        tracking_mode: z.string(),
      })
    )
    .parse(prodRows);
  if (products.length !== productIds.length) {
    throw new Error("validation.productNotFound");
  }
  const currencies = products.map((p) => parseCurrency(p.currency));
  if (
    needsUsdRate([money.purchaseCurrency, ...currencies]) &&
    money.usdRate === null
  ) {
    throw new Error(RATE_REQUIRED_ERROR);
  }
  return {
    currencyByProduct: new Map(
      products.map((p) => [p.id, parseCurrency(p.currency)])
    ),
    trackingByProduct: new Map(products.map((p) => [p.id, p.tracking_mode])),
  };
}

export async function recordPurchase(raw: unknown): Promise<{ id: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = recordPurchaseSchema.parse(raw);
  const operatorId = await requireOperatorId();
  const purchaseCurrency = input.currency;
  const usdRate = input.usdRate ?? null;

  let linesToReceive = input.lines;
  if (input.importShipmentId) {
    const shipment = await getImportShipment(input.importShipmentId);
    if (!shipment) {
      throw new Error("validation.importShipmentNotFound");
    }
    if (shipment.status === "received") {
      throw new Error("validation.importShipmentAlreadyReceived");
    }
    // Shipment costs are kept in the shipment's own currency.
    const overhead = convertMoney(
      shipmentTotalCosts(shipment),
      parseCurrency(shipment.currency_code),
      purchaseCurrency,
      usdRate
    );
    const landedUnitCosts = applyLandedCostsToLines(input.lines, overhead);
    linesToReceive = input.lines.map((line, index) => ({
      ...line,
      unitCost: roundMoney(landedUnitCosts[index] ?? line.unitCost),
    }));
  }

  const totalCost = purchaseLinesTotalCost(linesToReceive);
  const paidNow = Math.min(roundMoney(input.amountPaidNow ?? 0), totalCost);
  const productIds = [...new Set(linesToReceive.map((l) => l.productId))];
  let purchaseId = "";

  await runInTransaction(async (db) => {
    if (input.supplierId) {
      const sup = await db.select<unknown>(
        "SELECT id FROM suppliers WHERE id = $1",
        [input.supplierId]
      );
      if (z.array(z.object({ id: z.string() })).parse(sup).length === 0) {
        throw new Error("validation.supplierNotFound");
      }
    }

    const { currencyByProduct, trackingByProduct } = await loadPurchaseProducts(
      db,
      productIds,
      { purchaseCurrency, usdRate }
    );

    purchaseId = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO purchases (id, supplier_id, reference, total_cost, notes, cashier_id, operator_id, currency_code, exchange_rate, usd_rate, amount_paid, balance_due, status, import_shipment_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'received', $13, $14)`,
      [
        purchaseId,
        input.supplierId ?? null,
        input.reference ?? null,
        totalCost,
        input.notes ?? null,
        operatorId,
        operatorId,
        purchaseCurrency,
        afnPerUnit(purchaseCurrency, usdRate),
        usdRate,
        paidNow,
        sumMoney([totalCost, -paidNow]),
        input.importShipmentId ?? null,
        now,
      ]
    );
    await recordPaidOnReceipt(db, {
      amount: paidNow,
      currencyCode: purchaseCurrency,
      exchangeRate: afnPerUnit(purchaseCurrency, usdRate),
      now,
      operatorId,
      purchaseId,
    });

    for (const line of linesToReceive) {
      const lineId = crypto.randomUUID();
      // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
      await db.execute(
        "INSERT INTO purchase_lines (id, purchase_id, product_id, quantity, unit_cost) VALUES ($1, $2, $3, $4, $5)",
        [lineId, purchaseId, line.productId, line.quantity, line.unitCost]
      );
      // Product cost and batch costs stay in the product's own currency.
      const productCost = convertMoney(
        line.unitCost,
        purchaseCurrency,
        currencyByProduct.get(line.productId) ?? "AFN",
        usdRate
      );
      const trackingMode = trackingByProduct.get(line.productId) ?? "none";
      await createBatchesForPurchaseLine(
        db,
        { ...line, unitCost: productCost },
        lineId,
        now,
        trackingMode
      );
      const movId = crypto.randomUUID();
      await db.execute(
        `INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at) VALUES ($1, $2, 'purchase', $3, $4, $5, $6)`,
        [movId, line.productId, line.quantity, purchaseId, operatorId, now]
      );
      await adjustProductStock(db, line.productId, line.quantity);
      await db.execute("UPDATE products SET cost_price = $1 WHERE id = $2", [
        productCost,
        line.productId,
      ]);
    }

    await appendAuditLog(db, {
      action: "purchase.recorded",
      actorUserId: operatorId,
      entity: "purchase",
      entityId: purchaseId,
      payload: JSON.stringify({
        currency: purchaseCurrency,
        lineCount: linesToReceive.length,
        totalCost,
        usdRate,
      }),
    });

    if (input.importShipmentId) {
      // Conditional update inside the write transaction: a second submit of
      // the same shipment (double-click) changes no row and rolls back.
      const shipmentUpdate = await db.execute(
        "UPDATE import_shipments SET status = 'received', updated_at = $1 WHERE id = $2 AND status <> 'received'",
        [now, input.importShipmentId]
      );
      if (shipmentUpdate.rowsAffected !== 1) {
        throw new Error("validation.importShipmentAlreadyReceived");
      }
      await appendAuditLog(db, {
        action: "import_shipment.received",
        actorUserId: operatorId,
        entity: "import_shipment",
        entityId: input.importShipmentId,
        payload: JSON.stringify({ purchaseId }),
      });
    }
  });

  return { id: purchaseId };
}

export async function listPurchasesForSupplier(
  supplierId: string,
  limit = 50
): Promise<PurchaseRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT p.id, p.supplier_id, s.name AS supplier_name, p.reference, p.total_cost, p.amount_paid, p.balance_due, p.notes, p.cashier_id, p.operator_id, p.currency_code, p.exchange_rate, p.usd_rate, p.created_at
     FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.supplier_id = $1 ORDER BY p.created_at DESC LIMIT $2`,
    [supplierId, limit]
  );
  return z.array(purchaseRowSchema).parse(raw);
}
