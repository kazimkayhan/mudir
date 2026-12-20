import type { CurrencyCode, MoneyByCurrency } from "@/domain/money/currency";
import {
  addMoneyByCurrency,
  emptyMoneyByCurrency,
} from "@/domain/money/currency";
import { roundMoney } from "@/lib/format";

/** Window used for the sales rate and the "sold recently" column. */
export const SALES_WINDOW_DAYS = 30;
/** Stock that will run out within this many days at the current sales rate is "low". */
export const LOW_STOCK_COVER_DAYS = 14;
/** In-stock products with no sale for this many days (and older than that) are "slow". */
export const SLOW_MOVING_DAYS = 90;

const MS_PER_DAY = 86_400_000;

export type InventoryStockStatus = "out" | "low" | "slow" | "ok";

export interface InventoryReportSourceRow {
  barcode: string | null;
  /** "new" or "used"; shown so two products with the same name can be told apart. */
  condition: string;
  costPrice: number;
  createdAt: string;
  /** Currency of costPrice, salePrice and the stock values. */
  currency: CurrencyCode;
  id: string;
  lastSoldAt: string | null;
  name: string;
  onHandQty: number;
  salePrice: number;
  sku: string | null;
  /** Units sold in the last SALES_WINDOW_DAYS days, returned sales excluded. */
  soldInWindow: number;
}

export interface InventoryReportRow extends InventoryReportSourceRow {
  /** Days until stock runs out at the recent sales rate; null when nothing sold recently. */
  daysOfCover: number | null;
  /** Whole days since the last sale, or since the product was added if it never sold. */
  daysWithoutSale: number;
  status: InventoryStockStatus;
  stockCostValue: number;
  stockSaleValue: number;
}

/** Stock values are kept per currency: AFN and USD prices are never added together. */
export interface InventoryReportSummary {
  potentialProfit: MoneyByCurrency;
  productCount: number;
  statusCounts: Record<InventoryStockStatus, number>;
  stockCostValue: MoneyByCurrency;
  stockSaleValue: MoneyByCurrency;
  totalUnits: number;
}

const daysBetween = (fromIso: string, now: Date): number =>
  (now.getTime() - new Date(fromIso).getTime()) / MS_PER_DAY;

const resolveStatus = (
  row: InventoryReportSourceRow,
  daysOfCover: number | null,
  daysWithoutSale: number
): InventoryStockStatus => {
  if (row.onHandQty <= 0) {
    return "out";
  }
  if (daysOfCover !== null && daysOfCover < LOW_STOCK_COVER_DAYS) {
    return "low";
  }
  if (daysWithoutSale >= SLOW_MOVING_DAYS) {
    return "slow";
  }
  return "ok";
};

export const buildInventoryReportRow = (
  row: InventoryReportSourceRow,
  now: Date
): InventoryReportRow => {
  // Negative stock (a data problem) is shown as-is but never adds value.
  const countableQty = Math.max(row.onHandQty, 0);
  const dailyRate = row.soldInWindow / SALES_WINDOW_DAYS;
  const daysOfCover =
    dailyRate > 0 ? Math.floor(countableQty / dailyRate) : null;
  const daysWithoutSale = Math.max(
    Math.floor(daysBetween(row.lastSoldAt ?? row.createdAt, now)),
    0
  );
  return {
    ...row,
    daysOfCover,
    daysWithoutSale,
    status: resolveStatus(row, daysOfCover, daysWithoutSale),
    stockCostValue: roundMoney(countableQty * row.costPrice),
    stockSaleValue: roundMoney(countableQty * row.salePrice),
  };
};

export const summarizeInventoryReport = (
  rows: InventoryReportRow[]
): InventoryReportSummary => {
  const statusCounts: Record<InventoryStockStatus, number> = {
    low: 0,
    ok: 0,
    out: 0,
    slow: 0,
  };
  let stockCostValue = emptyMoneyByCurrency();
  let stockSaleValue = emptyMoneyByCurrency();
  let potentialProfit = emptyMoneyByCurrency();
  let totalUnits = 0;
  for (const row of rows) {
    statusCounts[row.status] += 1;
    stockCostValue = addMoneyByCurrency(
      stockCostValue,
      row.currency,
      row.stockCostValue
    );
    stockSaleValue = addMoneyByCurrency(
      stockSaleValue,
      row.currency,
      row.stockSaleValue
    );
    potentialProfit = addMoneyByCurrency(
      potentialProfit,
      row.currency,
      roundMoney(row.stockSaleValue - row.stockCostValue)
    );
    totalUnits += Math.max(row.onHandQty, 0);
  }
  return {
    potentialProfit,
    productCount: rows.length,
    statusCounts,
    stockCostValue,
    stockSaleValue,
    totalUnits,
  };
};
