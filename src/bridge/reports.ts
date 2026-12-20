import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { MoneyByCurrency } from "@/domain/money/currency";
import {
  addMoneyByCurrency,
  emptyMoneyByCurrency,
  parseCurrency,
} from "@/domain/money/currency";
import type { ArAgingBucket } from "@/domain/reports/ar-aging";
import { bucketArAging } from "@/domain/reports/ar-aging";
import type { InventoryReportRow } from "@/domain/reports/inventory-report";
import {
  buildInventoryReportRow,
  SALES_WINDOW_DAYS,
} from "@/domain/reports/inventory-report";
import type { ChannelTotals, PlLiteSummary } from "@/domain/reports/rollup";
import {
  computePlLite,
  rollupSalesByChannel,
  rollupSalesByDay,
  salesMapToChartSeries,
} from "@/domain/reports/rollup";
import { resolveSalePaymentState } from "@/domain/sales/payment-status";
import { loadAppDatabase } from "@/lib/app-db";
import { roundMoney } from "@/lib/format";

/**
 * Report totals are in afghani. Every sale and expense row keeps the rate it
 * was made at (exchange_rate = afghani per unit of its currency, 1 for AFN),
 * so dollar rows are converted at their own day's rate, never today's.
 */
const SALE_TOTAL_AFN = "ROUND(total_amount * exchange_rate, 2)";
const EXPENSE_AFN = "ROUND(amount * exchange_rate, 2)";

const saleRollupRowSchema = z.object({
  channel: z.string().optional(),
  created_at: z.string(),
  returned_at: z.string().nullable(),
  total_amount: z.coerce.number(),
});

const saleChannelRowSchema = z.object({
  channel: z.string().optional(),
  returned_at: z.string().nullable(),
  total_amount: z.coerce.number(),
});

export interface ArAgingCustomerRow {
  aging: ArAgingBucket;
  customerId: string;
  customerName: string;
}

/**
 * Customer debt by age. Buckets are in afghani, each sale converted at the
 * rate saved on it; `outstanding` keeps the same debt in its own currencies.
 */
export async function fetchArAgingReport(): Promise<{
  customers: ArAgingCustomerRow[];
  outstanding: MoneyByCurrency;
  totals: ArAgingBucket;
}> {
  if (!isTauri()) {
    return {
      customers: [],
      outstanding: emptyMoneyByCurrency(),
      totals: {
        current: 0,
        days31to60: 0,
        days61to90: 0,
        over90: 0,
        total: 0,
      },
    };
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT c.id AS customer_id, c.name AS customer_name, s.created_at,
            s.total_amount, s.paid_amount, s.change_amount,
            s.currency_code, s.exchange_rate
     FROM sales s
     INNER JOIN customers c ON c.id = s.customer_id
     WHERE s.returned_at IS NULL
     ORDER BY c.name ASC, s.created_at ASC`
  );
  const rows = z
    .array(
      z.object({
        change_amount: z.coerce.number().default(0),
        created_at: z.string(),
        currency_code: z.string().nullable(),
        customer_id: z.string(),
        customer_name: z.string(),
        exchange_rate: z.coerce.number().default(1),
        paid_amount: z.coerce.number(),
        total_amount: z.coerce.number(),
      })
    )
    .parse(raw);

  const byCustomer = new Map<
    string,
    { name: string; sales: { balanceDue: number; createdAt: string }[] }
  >();
  let outstanding = emptyMoneyByCurrency();
  for (const row of rows) {
    const { balanceDue: saleBalance } = resolveSalePaymentState({
      change_amount: row.change_amount,
      paid_amount: row.paid_amount,
      total_amount: row.total_amount,
    });
    if (saleBalance <= 0) {
      continue;
    }
    outstanding = addMoneyByCurrency(
      outstanding,
      parseCurrency(row.currency_code),
      saleBalance
    );
    const balanceDue = roundMoney(saleBalance * row.exchange_rate);
    const entry = byCustomer.get(row.customer_id) ?? {
      name: row.customer_name,
      sales: [],
    };
    entry.sales.push({
      balanceDue,
      createdAt: row.created_at,
    });
    byCustomer.set(row.customer_id, entry);
  }

  const customers: ArAgingCustomerRow[] = [];
  const allSales: { balanceDue: number; createdAt: string }[] = [];
  for (const [customerId, { name, sales }] of byCustomer) {
    const aging = bucketArAging(
      sales.map((s) => ({ balanceDue: s.balanceDue, createdAt: s.createdAt }))
    );
    customers.push({ aging, customerId, customerName: name });
    allSales.push(...sales);
  }

  return {
    customers,
    outstanding,
    totals: bucketArAging(
      allSales.map((s) => ({
        balanceDue: s.balanceDue,
        createdAt: s.createdAt,
      }))
    ),
  };
}

async function fetchCogsForSoldUnits(sinceIso: string): Promise<number> {
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT COALESCE(SUM(
       CASE
         WHEN si.unit_cost IS NOT NULL
           THEN ROUND(si.quantity * si.unit_cost * s.exchange_rate, 2)
         WHEN batch_cost.line_cost IS NOT NULL THEN batch_cost.line_cost
         ELSE si.quantity * p.cost_price
       END
     ), 0) AS total
     FROM sale_items si
     INNER JOIN sales s ON s.id = si.sale_id
     INNER JOIN products p ON p.id = si.product_id
     LEFT JOIN (
       SELECT sib.sale_item_id, SUM(sib.quantity * ib.unit_cost) AS line_cost
       FROM sale_item_batches sib
       INNER JOIN inventory_batches ib ON ib.id = sib.batch_id
       GROUP BY sib.sale_item_id
     ) batch_cost ON batch_cost.sale_item_id = si.id
     WHERE s.returned_at IS NULL AND s.created_at >= $1`,
    [sinceIso]
  );
  const rows = z.array(z.object({ total: z.coerce.number() })).parse(raw);
  return rows[0]?.total ?? 0;
}

export interface SalesDayPoint {
  day: string;
  total: number;
}
export interface ExpenseCategoryPoint {
  category: string;
  total: number;
}
export interface TopProductPoint {
  name: string;
  productId: string;
  quantity: number;
  revenue: number;
}

/** سری فروش روزانه برای Recharts (فروش‌های برگشت‌خورده حذف می‌شوند). */
export async function fetchSalesDailySeries(
  dayCount: number
): Promise<SalesDayPoint[]> {
  if (!isTauri() || dayCount < 1) {
    return salesMapToChartSeries(new Map(), Math.max(1, dayCount));
  }
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - dayCount - 1);
  const sinceIso = since.toISOString();
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT created_at, ${SALE_TOTAL_AFN} AS total_amount, returned_at FROM sales WHERE created_at >= $1`,
    [sinceIso]
  );
  const rows = z.array(saleRollupRowSchema).parse(raw);
  const map = rollupSalesByDay(rows);
  return salesMapToChartSeries(map, dayCount);
}

const daysAgoIso = (days: number): string => {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);
  return since.toISOString();
};

/** Expense totals per category over the last `days` days, largest first. */
export async function fetchExpenseTotalsByCategory(
  days = 30
): Promise<ExpenseCategoryPoint[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT category, SUM(${EXPENSE_AFN}) as total FROM expenses WHERE created_at >= $1 GROUP BY category ORDER BY total DESC`,
    [daysAgoIso(days)]
  );
  return z
    .array(
      z.object({
        category: z.string(),
        total: z.coerce.number(),
      })
    )
    .parse(raw);
}

export async function fetchChannelTotals(days = 30): Promise<ChannelTotals> {
  if (!isTauri()) {
    return { inStore: 0, net: 0, online: 0, returns: 0 };
  }
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT channel, ${SALE_TOTAL_AFN} AS total_amount, returned_at FROM sales WHERE created_at >= $1`,
    [since.toISOString()]
  );
  const rows = z.array(saleChannelRowSchema).parse(raw);
  return rollupSalesByChannel(
    rows.map((r) => ({
      channel: r.channel ?? "in_store",
      returned_at: r.returned_at,
      total_amount: r.total_amount,
    }))
  );
}

/** Best-selling products by revenue over the last `days` days. */
export async function fetchTopProducts(
  limit = 10,
  days = 30
): Promise<TopProductPoint[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT si.product_id as product_id, p.name as name,
      SUM(si.quantity) as quantity,
      SUM(ROUND(si.quantity * si.unit_price * s.exchange_rate, 2)) as revenue
     FROM sale_items si
     JOIN products p ON p.id = si.product_id
     JOIN sales s ON s.id = si.sale_id
     WHERE s.returned_at IS NULL AND s.created_at >= $2
     GROUP BY si.product_id
     ORDER BY revenue DESC
     LIMIT $1`,
    [limit, daysAgoIso(days)]
  );
  return z
    .array(
      z.object({
        name: z.string(),
        product_id: z.string(),
        quantity: z.coerce.number(),
        revenue: z.coerce.number(),
      })
    )
    .parse(raw)
    .map((row) => ({
      name: row.name,
      productId: row.product_id,
      quantity: row.quantity,
      revenue: row.revenue,
    }));
}

const inventoryReportRowSchema = z.object({
  barcode: z.string().nullable(),
  condition: z.string().nullable(),
  cost_price: z.coerce.number(),
  created_at: z.string(),
  currency: z.string().nullable(),
  id: z.string(),
  last_sold_at: z.string().nullable(),
  name: z.string(),
  on_hand_qty: z.coerce.number(),
  sale_price: z.coerce.number(),
  sku: z.string().nullable(),
  sold_in_window: z.coerce.number(),
});

/** One row per active product: stock, value, recent sales and a stock status. */
export async function fetchInventoryReport(
  now = new Date()
): Promise<InventoryReportRow[]> {
  if (!isTauri()) {
    return [];
  }
  const since = new Date(now);
  since.setUTCDate(since.getUTCDate() - SALES_WINDOW_DAYS);
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT p.id, p.name, p.sku, p.barcode, p.condition, p.on_hand_qty, p.cost_price, p.sale_price, p.currency, p.created_at,
            COALESCE(sold.sold_in_window, 0) AS sold_in_window,
            sold.last_sold_at
     FROM products p
     LEFT JOIN (
       SELECT si.product_id,
              SUM(CASE WHEN s.created_at >= $1 THEN si.quantity ELSE 0 END) AS sold_in_window,
              MAX(s.created_at) AS last_sold_at
       FROM sale_items si
       INNER JOIN sales s ON s.id = si.sale_id
       WHERE s.returned_at IS NULL
       GROUP BY si.product_id
     ) sold ON sold.product_id = p.id
     WHERE p.is_active = 1
     ORDER BY p.name COLLATE NOCASE`,
    [since.toISOString()]
  );
  return z
    .array(inventoryReportRowSchema)
    .parse(raw)
    .map((row) =>
      buildInventoryReportRow(
        {
          barcode: row.barcode,
          condition: row.condition ?? "new",
          costPrice: row.cost_price,
          createdAt: row.created_at,
          currency: parseCurrency(row.currency),
          id: row.id,
          lastSoldAt: row.last_sold_at,
          name: row.name,
          onHandQty: row.on_hand_qty,
          salePrice: row.sale_price,
          sku: row.sku,
          soldInWindow: row.sold_in_window,
        },
        now
      )
    );
}

const CSV_NEEDS_QUOTES = /[",\n\r]/u;

const csvCell = (value: string | number | null): string => {
  const text = value === null ? "" : String(value);
  return CSV_NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Inventory report as CSV (UTF-8 BOM so Excel shows Dari correctly). */
export function inventoryReportCsv(
  rows: InventoryReportRow[],
  headers: string[],
  statusLabel: (row: InventoryReportRow) => string
): string {
  const lines = rows.map((row) =>
    [
      row.name,
      row.sku,
      row.barcode,
      row.onHandQty,
      row.currency,
      row.costPrice,
      row.salePrice,
      row.stockCostValue,
      row.stockSaleValue,
      row.soldInWindow,
      row.lastSoldAt?.slice(0, 10) ?? null,
      statusLabel(row),
    ]
      .map(csvCell)
      .join(",")
  );
  return `\uFEFF${[headers.map(csvCell).join(","), ...lines].join("\n")}`;
}

/** Stock at cost, kept per product currency (AFN and USD never added). */
export async function fetchStockValuation(): Promise<MoneyByCurrency> {
  if (!isTauri()) {
    return emptyMoneyByCurrency();
  }
  const db = await loadAppDatabase();
  // Negative stock is a data problem, not value; matches the inventory report.
  const raw = await db.select<unknown>(
    "SELECT currency, COALESCE(SUM(MAX(on_hand_qty, 0) * cost_price), 0) as total FROM products WHERE is_active = 1 GROUP BY currency"
  );
  const rows = z
    .array(
      z.object({ currency: z.string().nullable(), total: z.coerce.number() })
    )
    .parse(raw);
  let totals = emptyMoneyByCurrency();
  for (const row of rows) {
    totals = addMoneyByCurrency(totals, parseCurrency(row.currency), row.total);
  }
  return totals;
}

export async function fetchPlSummary(days = 30): Promise<PlLiteSummary> {
  if (!isTauri()) {
    return computePlLite(0, 0, 0);
  }
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);
  const sinceIso = since.toISOString();
  const db = await loadAppDatabase();
  const [revenueRaw, cogs, expenseRaw] = await Promise.all([
    db.select<unknown>(
      `SELECT COALESCE(SUM(${SALE_TOTAL_AFN}), 0) as total FROM sales WHERE returned_at IS NULL AND created_at >= $1`,
      [sinceIso]
    ),
    fetchCogsForSoldUnits(sinceIso),
    db.select<unknown>(
      `SELECT COALESCE(SUM(${EXPENSE_AFN}), 0) as total FROM expenses WHERE created_at >= $1`,
      [sinceIso]
    ),
  ]);
  const totalRows = z.array(z.object({ total: z.coerce.number() }));
  return computePlLite(
    totalRows.parse(revenueRaw)[0]?.total ?? 0,
    cogs,
    totalRows.parse(expenseRaw)[0]?.total ?? 0
  );
}

export function salesCsvWithBom(rows: SalesDayPoint[]): string {
  const header = "\uFEFFday,total_afn\n";
  const body = rows.map((r) => `${r.day},${r.total}`).join("\n");
  return header + body;
}
