import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import type { CurrencyCode } from "@/domain/money/currency";
import {
  afnPerUnit,
  convertMoney,
  parseCurrency,
  RATE_REQUIRED_ERROR,
  sumMoney,
  usdRateSchema,
} from "@/domain/money/currency";
import { createSaleAtomic, createSaleSchema } from "@/domain/sales/create-sale";
import { derivePaymentStatus } from "@/domain/sales/payment-status";
import { returnSaleAtomic, returnSaleSchema } from "@/domain/sales/return-sale";
import {
  computeSaleMoney,
  defaultSaleCurrency,
} from "@/domain/sales/sale-money";
import { updateSaleAtomic, updateSaleSchema } from "@/domain/sales/update-sale";
import type {
  MutableSaleStore,
  ProductState,
  SaleLineRecord,
  SaleRecord,
} from "@/domain/types";
import { loadAppDatabase } from "@/lib/app-db";
import { applySaleLineBatches } from "@/lib/apply-sale-line-batches";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";
import type { SaleBatchPick } from "@/lib/sale-batch-allocation";
import { batchRowToInventoryBatch } from "@/lib/sale-batch-allocation";
import {
  loadAvailableBatches,
  restoreSaleBatchAllocations,
} from "@/lib/sale-batch-restore";
import { adjustProductStock } from "@/lib/stock";

const productStockRowSchema = z.object({
  cost_price: z.coerce.number().default(0),
  currency: z.string().nullable().default("AFN"),
  id: z.string(),
  name: z.string(),
  on_hand_qty: z.coerce.number().int(),
  tracking_mode: z.string().default("none"),
});

type ProductStockRow = z.infer<typeof productStockRowSchema>;

const saleRowSchema = z.object({
  balance_due: z.coerce.number().default(0),
  cashier_id: z.string(),
  change_amount: z.coerce.number(),
  channel: z.string(),
  created_at: z.string(),
  currency_code: z.string(),
  customer_id: z.string().nullable(),
  discount_amount: z.coerce.number(),
  exchange_rate: z.coerce.number(),
  id: z.string(),
  operator_id: z.string().nullable(),
  order_id: z.string().nullable(),
  paid_amount: z.coerce.number(),
  payment_status: z.string().default("paid"),
  returned_at: z.string().nullable().optional(),
  subtotal: z.coerce.number(),
  tax_amount: z.coerce.number(),
  total_amount: z.coerce.number(),
  usd_rate: z.coerce.number().nullable().optional(),
});

export interface SaleDetail {
  items: {
    id: string;
    product_id: string;
    product_name: string | null;
    quantity: number;
    /** In the sale currency. */
    unit_price: number;
    /** The product's price as it stood at sale time, in its own currency. */
    original_unit_price: number;
    price_currency: string;
  }[];
  payments: {
    id: string;
    amount: number;
    method: string;
    currency_code: string;
    exchange_rate: number;
    /** The part of the payment counted against the sale, in the sale currency. */
    applied_amount: number;
  }[];
  sale: z.infer<typeof saleRowSchema> & {
    customer_name: string | null;
  };
}

type SaleDb = Awaited<ReturnType<typeof loadAppDatabase>>;

async function insertSaleStockMovements(
  db: SaleDb,
  movements: MutableSaleStore["stockMovements"],
  saleId: string,
  operatorId: string
): Promise<void> {
  for (const m of movements) {
    if (m.refId !== saleId) {
      continue;
    }
    // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
    await db.execute(
      "INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [
        m.id,
        m.productId,
        m.type,
        m.quantityDelta,
        m.refId,
        operatorId,
        m.createdAt,
      ]
    );
    await adjustProductStock(db, m.productId, m.quantityDelta);
  }
}

interface TenderedRow {
  amount: number;
  currency: CurrencyCode;
  method: string;
}

/**
 * One row per payment as handed over (e.g. $90 and 200 AFN), with its own
 * currency and rate, plus the amount it counts for in the sale currency.
 */
async function insertSalePaymentRows(
  db: SaleDb,
  sale: SaleRecord,
  rows: readonly TenderedRow[],
  appliedAmounts: readonly number[],
  usdRate: number | null
): Promise<void> {
  for (const [index, p] of rows.entries()) {
    // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
    await db.execute(
      `INSERT INTO payments (id, sale_id, amount, method, currency_code, exchange_rate, applied_amount, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        crypto.randomUUID(),
        sale.id,
        p.amount,
        p.method,
        p.currency,
        afnPerUnit(p.currency, usdRate),
        appliedAmounts[index] ?? p.amount,
        sale.createdAt,
      ]
    );
  }
}

/**
 * Cost of one sold unit in the sale currency, frozen on the sale line so
 * profit does not change when purchase prices or the rate change later.
 * Batch costs and the product cost are both in the product's currency.
 */
async function saleLineUnitCost(
  db: SaleDb,
  options: {
    lineId: string;
    product: ProductStockRow | undefined;
    quantity: number;
    saleCurrency: CurrencyCode;
    usdRate: number | null;
  }
): Promise<number> {
  const raw = await db.select<unknown>(
    `SELECT SUM(sib.quantity * ib.unit_cost) AS line_cost
     FROM sale_item_batches sib
     INNER JOIN inventory_batches ib ON ib.id = sib.batch_id
     WHERE sib.sale_item_id = $1`,
    [options.lineId]
  );
  const [row] = z
    .array(z.object({ line_cost: z.coerce.number().nullable() }))
    .parse(raw);
  const batchCost = row?.line_cost ?? null;
  const unitCost =
    batchCost !== null && options.quantity > 0
      ? batchCost / options.quantity
      : (options.product?.cost_price ?? 0);
  return convertMoney(
    unitCost,
    parseCurrency(options.product?.currency),
    options.saleCurrency,
    options.usdRate
  );
}

function saleRowToRecord(row: z.infer<typeof saleRowSchema>): SaleRecord {
  return {
    cashierId: row.operator_id ?? row.cashier_id,
    changeAmount: row.change_amount,
    createdAt: row.created_at,
    customerId: row.customer_id ?? undefined,
    discountAmount: row.discount_amount,
    id: row.id,
    paidAmount: row.paid_amount,
    returnedAt: row.returned_at ?? undefined,
    subtotal: row.subtotal,
    taxAmount: row.tax_amount,
    totalAmount: row.total_amount,
  };
}

interface CompleteSaleOptions {
  channel?: "in_store" | "online";
  orderId?: string;
  /** Money handed over; each row in its own currency (default: sale currency). */
  payments?: { amount: number; currency?: CurrencyCode; method: string }[];
  /** Currency the sale (and any balance owed) is kept in. */
  saleCurrency?: CurrencyCode;
  /** Afghani per dollar, typed at checkout; required when dollars are involved. */
  usdRate?: number | null;
}

const PRODUCT_STOCK_SELECT =
  "SELECT id, name, on_hand_qty, tracking_mode, cost_price, currency FROM products";

const parseOptionalRate = (rate: number | null | undefined): number | null =>
  rate === null || rate === undefined ? null : usdRateSchema.parse(rate);

export async function completePosSale(
  raw: unknown,
  options: CompleteSaleOptions = {}
): Promise<{ saleId: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = createSaleSchema.parse(raw);
  const usdRate = parseOptionalRate(options.usdRate);
  const operatorId = await requireOperatorId();
  const channel = options.channel ?? "in_store";
  const productIds = [...new Set(input.items.map((i) => i.productId))];
  let saleId = "";

  await runInTransaction(async (db) => {
    const placeholders = productIds.map((_, i) => `$${i + 1}`).join(", ");
    const rows = await db.select<unknown>(
      `${PRODUCT_STOCK_SELECT} WHERE id IN (${placeholders}) AND is_active = 1`,
      productIds
    );
    const parsed = z.array(productStockRowSchema).parse(rows);
    if (parsed.length !== productIds.length) {
      throw new Error("validation.insufficientStock");
    }
    const productById = new Map(parsed.map((row) => [row.id, row]));

    // Prices come in the product's currency unless the caller says otherwise
    // (an online order's lines are already in the order currency).
    const pricedLines = input.items.map((item) => ({
      currency:
        item.priceCurrency ??
        parseCurrency(productById.get(item.productId)?.currency),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    }));
    const saleCurrency =
      options.saleCurrency ??
      defaultSaleCurrency(pricedLines.map((line) => line.currency));
    const tendered: TenderedRow[] = (
      options.payments ?? [{ amount: input.paidAmount, method: "cash" }]
    ).map((p) => ({
      amount: p.amount,
      currency: p.currency ?? saleCurrency,
      method: p.method,
    }));
    const money = computeSaleMoney({
      discount: input.discountAmount,
      lines: pricedLines,
      payments: tendered,
      saleCurrency,
      usdRate,
    });
    if (money.rateMissing) {
      throw new Error(RATE_REQUIRED_ERROR);
    }

    const batchRaw = await db.select<unknown>(
      `SELECT id, product_id, serial_number, lot_number, expiry_date, qty_on_hand, unit_cost, status, purchase_line_id, received_at
       FROM inventory_batches WHERE product_id IN (${placeholders}) AND status = 'available' AND qty_on_hand > 0`,
      productIds
    );
    const inventoryBatches = z
      .array(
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
      )
      .parse(batchRaw)
      .map(batchRowToInventoryBatch);

    const trackingByProduct = new Map(
      parsed.map((row) => [row.id, row.tracking_mode])
    );

    const products = new Map<string, ProductState>();
    for (const r of parsed) {
      products.set(r.id, {
        id: r.id,
        name: r.name,
        onHandQty: r.on_hand_qty,
      });
    }

    const store: MutableSaleStore = {
      auditLogs: [],
      payments: [],
      products,
      saleItems: new Map(),
      sales: [],
      stockMovements: [],
    };

    const result = createSaleAtomic(store, {
      ...input,
      cashierId: operatorId,
      items: input.items.map((item, index) => ({
        ...item,
        unitPrice: money.lineUnitPrices[index] ?? 0,
      })),
      paidAmount: sumMoney([money.applied, money.change]),
    });
    if (!result.ok) {
      throw new Error(result.error);
    }
    const { sale } = result;
    saleId = sale.id;
    const lines = store.saleItems.get(sale.id);
    if (!lines || sale.totalAmount !== money.total) {
      throw new Error("validation.internalError");
    }

    await db.execute(
      `INSERT INTO sales (id, cashier_id, operator_id, customer_id, channel, order_id, currency_code, exchange_rate, usd_rate, subtotal, discount_amount, tax_amount, total_amount, paid_amount, change_amount, balance_due, payment_status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        sale.id,
        operatorId,
        operatorId,
        sale.customerId ?? null,
        channel,
        options.orderId ?? null,
        saleCurrency,
        afnPerUnit(saleCurrency, usdRate),
        usdRate,
        sale.subtotal,
        sale.discountAmount,
        sale.taxAmount,
        sale.totalAmount,
        sale.paidAmount,
        sale.changeAmount,
        money.balanceDue,
        derivePaymentStatus(money.balanceDue),
        sale.createdAt,
      ]
    );

    for (const [index, line] of lines.entries()) {
      const inputLine = input.items[index];
      const priced = pricedLines[index];
      const lineId = crypto.randomUUID();
      // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
      await db.execute(
        `INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, price_currency, original_unit_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          lineId,
          line.saleId,
          line.productId,
          line.quantity,
          line.unitPrice,
          priced?.currency ?? saleCurrency,
          priced?.unitPrice ?? line.unitPrice,
        ]
      );

      await applySaleLineBatches(
        db,
        inventoryBatches,
        trackingByProduct,
        line,
        inputLine,
        lineId
      );
      const unitCost = await saleLineUnitCost(db, {
        lineId,
        product: productById.get(line.productId),
        quantity: line.quantity,
        saleCurrency,
        usdRate,
      });
      await db.execute("UPDATE sale_items SET unit_cost = $1 WHERE id = $2", [
        unitCost,
        lineId,
      ]);
    }

    await insertSaleStockMovements(
      db,
      store.stockMovements,
      sale.id,
      operatorId
    );
    await insertSalePaymentRows(
      db,
      sale,
      tendered,
      money.paymentAmounts,
      usdRate
    );

    await appendAuditLog(db, {
      action: "sale.created",
      actorUserId: operatorId,
      entity: "sale",
      entityId: sale.id,
      payload: JSON.stringify({
        channel,
        currency: saleCurrency,
        lines: lines.length,
        total: sale.totalAmount,
        usdRate,
      }),
    });
  });

  return { saleId };
}

export interface RecentSaleRow {
  channel: string;
  created_at: string;
  currency_code: string;
  id: string;
  paid_amount: number;
  returned_at: string | null;
  total_amount: number;
}

export interface SaleListRow {
  balance_due: number;
  change_amount: number;
  channel: string;
  created_at: string;
  currency_code: string;
  customer_name: string | null;
  id: string;
  paid_amount: number;
  payment_status: string;
  returned_at: string | null;
  total_amount: number;
}

const saleListRowSchema = z.object({
  balance_due: z.coerce.number(),
  change_amount: z.coerce.number().default(0),
  channel: z.string(),
  created_at: z.string(),
  currency_code: z.string(),
  customer_name: z.string().nullable(),
  id: z.string(),
  paid_amount: z.coerce.number(),
  payment_status: z.string(),
  returned_at: z.string().nullable(),
  total_amount: z.coerce.number(),
});

export async function listSales(limit = 100): Promise<SaleListRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT s.id, s.total_amount, s.paid_amount, s.change_amount, s.balance_due, s.payment_status,
            s.channel, s.currency_code, s.created_at, s.returned_at,
            c.name AS customer_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     ORDER BY s.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return z.array(saleListRowSchema).parse(raw);
}

export async function getSaleDetail(
  saleId: string
): Promise<SaleDetail | null> {
  if (!isTauri()) {
    return null;
  }
  const db = await loadAppDatabase();
  const saleRaw = await db.select<unknown>(
    `SELECT s.id, s.cashier_id, s.operator_id, s.customer_id, s.channel, s.order_id, s.currency_code, s.exchange_rate,
            s.usd_rate, s.subtotal, s.discount_amount, s.tax_amount, s.total_amount, s.paid_amount, s.change_amount,
            s.balance_due, s.payment_status, s.created_at, s.returned_at,
            c.name AS customer_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.id = $1`,
    [saleId]
  );
  const sales = z
    .array(
      saleRowSchema.extend({
        customer_name: z.string().nullable(),
      })
    )
    .parse(saleRaw);
  const [sale] = sales;
  if (!sale) {
    return null;
  }
  const itemsRaw = await db.select<unknown>(
    `SELECT si.id, si.product_id, p.name AS product_name, si.quantity, si.unit_price,
            si.original_unit_price, si.price_currency
     FROM sale_items si LEFT JOIN products p ON p.id = si.product_id WHERE si.sale_id = $1`,
    [saleId]
  );
  const items = z
    .array(
      z.object({
        id: z.string(),
        original_unit_price: z.coerce.number().nullable(),
        price_currency: z.string().nullable(),
        product_id: z.string(),
        product_name: z.string().nullable(),
        quantity: z.coerce.number(),
        unit_price: z.coerce.number(),
      })
    )
    .parse(itemsRaw)
    .map((item) => ({
      ...item,
      original_unit_price: item.original_unit_price ?? item.unit_price,
      price_currency: item.price_currency ?? sale.currency_code,
    }));
  const payRaw = await db.select<unknown>(
    "SELECT id, amount, method, currency_code, exchange_rate, applied_amount FROM payments WHERE sale_id = $1",
    [saleId]
  );
  const payments = z
    .array(
      z.object({
        amount: z.coerce.number(),
        applied_amount: z.coerce.number().nullable(),
        currency_code: z.string(),
        exchange_rate: z.coerce.number().default(1),
        id: z.string(),
        method: z.string(),
      })
    )
    .parse(payRaw)
    .map((payment) => ({
      ...payment,
      applied_amount: payment.applied_amount ?? payment.amount,
    }));
  return { items, payments, sale };
}

/**
 * On a sale edit, keep the batches a product was sold from (serial/lot picks)
 * when its single line keeps the same quantity; otherwise let FIFO/FEFO pick.
 */
function reusablePicks(
  previousPicks: Map<string, SaleBatchPick[]>,
  updatedLines: SaleLineRecord[],
  line: SaleLineRecord
): SaleBatchPick[] | undefined {
  const picks = previousPicks.get(line.productId);
  if (!picks) {
    return;
  }
  const linesForProduct = updatedLines.filter(
    (candidate) => candidate.productId === line.productId
  );
  const pickedQty = picks.reduce((sum, pick) => sum + pick.quantity, 0);
  return linesForProduct.length === 1 && pickedQty === line.quantity
    ? picks
    : undefined;
}

interface PreviousSaleItem {
  original_unit_price: number | null;
  price_currency: string | null;
  unit_cost: number | null;
  unit_price: number;
}

interface EditedLineContext {
  availableBatches: Awaited<ReturnType<typeof loadAvailableBatches>>;
  previousByProduct: Map<string, PreviousSaleItem>;
  previousPicks: Map<string, SaleBatchPick[]>;
  productById: Map<string, ProductStockRow>;
  saleCurrency: CurrencyCode;
  trackingByProduct: Map<string, string>;
  updatedLines: SaleLineRecord[];
  /** The rate saved on the sale; empty for an afghani-only sale. */
  usdRate: number | null | undefined;
}

/** An unchanged price keeps the product price it was sold at. */
const editedLinePricing = (
  previous: PreviousSaleItem | undefined,
  unitPrice: number,
  saleCurrency: CurrencyCode
): { originalUnitPrice: number; priceCurrency: string } => {
  if (!previous || previous.unit_price !== unitPrice) {
    return { originalUnitPrice: unitPrice, priceCurrency: saleCurrency };
  }
  return {
    originalUnitPrice: previous.original_unit_price ?? unitPrice,
    priceCurrency: previous.price_currency ?? saleCurrency,
  };
};

async function insertEditedSaleLine(
  db: SaleDb,
  context: EditedLineContext,
  line: SaleLineRecord
): Promise<void> {
  const lineId = crypto.randomUUID();
  const previous = context.previousByProduct.get(line.productId);
  const pricing = editedLinePricing(
    previous,
    line.unitPrice,
    context.saleCurrency
  );
  await db.execute(
    `INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, price_currency, original_unit_price)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      lineId,
      line.saleId,
      line.productId,
      line.quantity,
      line.unitPrice,
      pricing.priceCurrency,
      pricing.originalUnitPrice,
    ]
  );
  await applySaleLineBatches(
    db,
    context.availableBatches,
    context.trackingByProduct,
    line,
    {
      batchPicks: reusablePicks(
        context.previousPicks,
        context.updatedLines,
        line
      ),
      productId: line.productId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
    },
    lineId
  );
  // The cost frozen at sale time stays; a newly added product is costed now.
  const unitCost =
    previous?.unit_cost ??
    (await saleLineUnitCost(db, {
      lineId,
      product: context.productById.get(line.productId),
      quantity: line.quantity,
      saleCurrency: context.saleCurrency,
      usdRate: context.usdRate ?? null,
    }));
  await db.execute("UPDATE sale_items SET unit_cost = $1 WHERE id = $2", [
    unitCost,
    lineId,
  ]);
}

export async function updatePosSale(raw: unknown): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = updateSaleSchema.parse(raw);
  const operatorId = await requireOperatorId();

  await runInTransaction(async (db) => {
    const saleRows = await db.select<unknown>(
      `SELECT id, cashier_id, operator_id, customer_id, channel, order_id, currency_code, exchange_rate, usd_rate,
              subtotal, discount_amount, tax_amount, total_amount, paid_amount, change_amount, created_at, returned_at
       FROM sales WHERE id = $1`,
      [input.saleId]
    );
    const saleParsed = z.array(saleRowSchema).parse(saleRows);
    const [row] = saleParsed;
    if (!row) {
      throw new Error("validation.saleNotFound");
    }
    if (row.returned_at) {
      throw new Error("validation.saleAlreadyReturned");
    }

    const itemRows = await db.select<unknown>(
      `SELECT sale_id, product_id, quantity, unit_price, price_currency, original_unit_price, unit_cost
       FROM sale_items WHERE sale_id = $1`,
      [input.saleId]
    );
    const itemsParsed = z
      .array(
        z.object({
          original_unit_price: z.coerce.number().nullable(),
          price_currency: z.string().nullable(),
          product_id: z.string(),
          quantity: z.coerce.number().int(),
          sale_id: z.string(),
          unit_cost: z.coerce.number().nullable(),
          unit_price: z.coerce.number(),
        })
      )
      .parse(itemRows);
    const saleCurrency = parseCurrency(row.currency_code);
    // A product already on the sale keeps the cost and original price it was
    // sold with; only products added in this edit are priced afresh.
    const previousByProduct = new Map<string, PreviousSaleItem>(
      itemsParsed.map((item) => [item.product_id, item])
    );

    const productIds = [
      ...new Set([
        ...itemsParsed.map((item) => item.product_id),
        ...input.items.map((item) => item.productId),
      ]),
    ];
    const placeholders = productIds.map((_, i) => `$${i + 1}`).join(", ");
    const prodRows = await db.select<unknown>(
      `SELECT id, name, on_hand_qty, tracking_mode, cost_price, currency FROM products WHERE id IN (${placeholders})`,
      productIds
    );
    const prods = z.array(productStockRowSchema).parse(prodRows);
    const productById = new Map(prods.map((product) => [product.id, product]));
    const trackingByProduct = new Map(
      prods.map((product) => [product.id, product.tracking_mode])
    );

    const products = new Map<string, ProductState>();
    for (const r of prods) {
      products.set(r.id, {
        id: r.id,
        name: r.name,
        onHandQty: r.on_hand_qty,
      });
    }

    const lines: SaleLineRecord[] = itemsParsed.map((item) => ({
      productId: item.product_id,
      quantity: item.quantity,
      saleId: item.sale_id,
      unitPrice: item.unit_price,
    }));

    const saleRecord = saleRowToRecord(row);
    const store: MutableSaleStore = {
      auditLogs: [],
      payments: [],
      products,
      saleItems: new Map([[saleRecord.id, lines]]),
      sales: [saleRecord],
      stockMovements: [],
    };

    const result = updateSaleAtomic(store, input, operatorId);
    if (!result.ok) {
      throw new Error(result.error);
    }

    const [updatedSale] = store.sales;
    const updatedLines = store.saleItems.get(saleRecord.id);
    if (!(updatedSale && updatedLines)) {
      throw new Error("validation.internalError");
    }

    await db.execute(
      `UPDATE sales
       SET customer_id = $1, subtotal = $2, discount_amount = $3, tax_amount = $4,
           total_amount = $5, balance_due = $6, payment_status = $7
       WHERE id = $8`,
      [
        input.customerId ?? null,
        updatedSale.subtotal,
        updatedSale.discountAmount,
        updatedSale.taxAmount,
        updatedSale.totalAmount,
        result.balanceDue,
        result.paymentStatus,
        saleRecord.id,
      ]
    );

    // Give the old lines' batch quantities back before replacing the lines;
    // the new lines are allocated again below.
    const previousPicks = await restoreSaleBatchAllocations(db, saleRecord.id);

    const existingItemIds = await db.select<unknown>(
      "SELECT id FROM sale_items WHERE sale_id = $1",
      [saleRecord.id]
    );
    const ids = z.array(z.object({ id: z.string() })).parse(existingItemIds);
    if (ids.length > 0) {
      const idPlaceholders = ids.map((_, i) => `$${i + 1}`).join(", ");
      await db.execute(
        `DELETE FROM sale_item_batches WHERE sale_item_id IN (${idPlaceholders})`,
        ids.map((entry) => entry.id)
      );
    }
    await db.execute("DELETE FROM sale_items WHERE sale_id = $1", [
      saleRecord.id,
    ]);

    const availableBatches = await loadAvailableBatches(db, productIds);
    const lineContext: EditedLineContext = {
      availableBatches,
      previousByProduct,
      previousPicks,
      productById,
      saleCurrency,
      trackingByProduct,
      updatedLines,
      usdRate: row.usd_rate,
    };
    for (const line of updatedLines) {
      // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
      await insertEditedSaleLine(db, lineContext, line);
    }

    for (const movement of store.stockMovements) {
      // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
      await db.execute(
        "INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [
          movement.id,
          movement.productId,
          movement.type,
          movement.quantityDelta,
          movement.refId,
          operatorId,
          movement.createdAt,
        ]
      );
      await adjustProductStock(db, movement.productId, movement.quantityDelta);
    }

    const audit = store.auditLogs.at(-1);
    if (audit) {
      await appendAuditLog(db, {
        action: audit.action,
        actorUserId: operatorId,
        entity: audit.entity,
        entityId: audit.entityId,
        payload: audit.payload,
      });
    }
  });
}

export async function returnPosSale(raw: unknown): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = returnSaleSchema.parse(raw);
  const operatorId = await requireOperatorId();

  await runInTransaction(async (db) => {
    const saleRows = await db.select<unknown>(
      "SELECT id, cashier_id, operator_id, customer_id, channel, order_id, currency_code, exchange_rate, subtotal, discount_amount, tax_amount, total_amount, paid_amount, change_amount, created_at, returned_at FROM sales WHERE id = $1",
      [input.originalSaleId]
    );
    const saleParsed = z.array(saleRowSchema).parse(saleRows);
    const [row] = saleParsed;
    if (!row) {
      throw new Error("validation.saleNotFound");
    }
    if (row.returned_at) {
      throw new Error("validation.saleAlreadyReturned");
    }

    const itemRows = await db.select<unknown>(
      "SELECT sale_id, product_id, quantity, unit_price FROM sale_items WHERE sale_id = $1",
      [input.originalSaleId]
    );
    const itemsParsed = z
      .array(
        z.object({
          product_id: z.string(),
          quantity: z.coerce.number().int(),
          sale_id: z.string(),
          unit_price: z.coerce.number(),
        })
      )
      .parse(itemRows);

    const productIds = [...new Set(itemsParsed.map((i) => i.product_id))];
    const placeholders = productIds.map((_, i) => `$${i + 1}`).join(", ");
    const prodRows = await db.select<unknown>(
      `SELECT id, name, on_hand_qty FROM products WHERE id IN (${placeholders})`,
      productIds
    );
    const prods = z.array(productStockRowSchema).parse(prodRows);

    const products = new Map<string, ProductState>();
    for (const r of prods) {
      products.set(r.id, {
        id: r.id,
        name: r.name,
        onHandQty: r.on_hand_qty,
      });
    }

    const lines: SaleLineRecord[] = itemsParsed.map((i) => ({
      productId: i.product_id,
      quantity: i.quantity,
      saleId: i.sale_id,
      unitPrice: i.unit_price,
    }));

    const saleRecord = saleRowToRecord(row);
    const store: MutableSaleStore = {
      auditLogs: [],
      payments: [],
      products,
      saleItems: new Map([[saleRecord.id, lines]]),
      sales: [saleRecord],
      stockMovements: [],
    };

    const result = returnSaleAtomic(store, {
      ...input,
      cashierId: operatorId,
    });
    if (!result.ok) {
      throw new Error(result.error);
    }

    const returnedAt = store.sales[0]?.returnedAt;
    if (!returnedAt) {
      throw new Error("validation.internalError");
    }

    // Returned units go back into the batches they were sold from.
    await restoreSaleBatchAllocations(db, saleRecord.id);

    for (const m of store.stockMovements) {
      // biome-ignore lint/performance/noAwaitInLoops: statements must run one at a time on the single transaction connection
      await db.execute(
        "INSERT INTO stock_movements (id, product_id, type, quantity_delta, ref_id, operator_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [
          m.id,
          m.productId,
          m.type,
          m.quantityDelta,
          m.refId,
          operatorId,
          m.createdAt,
        ]
      );
      await adjustProductStock(db, m.productId, m.quantityDelta);
    }

    await db.execute("UPDATE sales SET returned_at = $1 WHERE id = $2", [
      returnedAt,
      saleRecord.id,
    ]);

    await appendAuditLog(db, {
      action: "sale.returned",
      actorUserId: operatorId,
      entity: "sale",
      entityId: saleRecord.id,
      payload: JSON.stringify({ lines: lines.length }),
    });
  });
}

export async function getDashboardSalesTotals(): Promise<{
  inStoreToday: number;
  onlineToday: number;
  pendingOrders: number;
}> {
  if (!isTauri()) {
    return { inStoreToday: 0, onlineToday: 0, pendingOrders: 0 };
  }
  const db = await loadAppDatabase();
  const today = new Date().toISOString().slice(0, 10);
  const inStoreRaw = await db.select<unknown>(
    `SELECT COALESCE(SUM(ROUND(total_amount * exchange_rate, 2)), 0) as total FROM sales WHERE channel = 'in_store' AND returned_at IS NULL AND created_at >= $1`,
    [`${today}T00:00:00.000Z`]
  );
  const onlineRaw = await db.select<unknown>(
    `SELECT COALESCE(SUM(ROUND(total_amount * exchange_rate, 2)), 0) as total FROM sales WHERE channel = 'online' AND returned_at IS NULL AND created_at >= $1`,
    [`${today}T00:00:00.000Z`]
  );
  const pendingRaw = await db.select<unknown>(
    "SELECT COUNT(*) as n FROM online_orders WHERE status IN ('pending', 'confirmed')"
  );
  const totalRows = z.array(z.object({ total: z.coerce.number() }));
  const countRows = z.array(z.object({ n: z.coerce.number() }));
  return {
    inStoreToday: totalRows.parse(inStoreRaw)[0]?.total ?? 0,
    onlineToday: totalRows.parse(onlineRaw)[0]?.total ?? 0,
    pendingOrders: countRows.parse(pendingRaw)[0]?.n ?? 0,
  };
}
