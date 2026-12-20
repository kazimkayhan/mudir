import { describe, expect, it } from "vitest";
import type { InventoryReportSourceRow } from "./inventory-report";
import {
  buildInventoryReportRow,
  summarizeInventoryReport,
} from "./inventory-report";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

const baseRow = (
  overrides: Partial<InventoryReportSourceRow>
): InventoryReportSourceRow => ({
  barcode: null,
  condition: "new",
  costPrice: 100,
  createdAt: daysAgo(200),
  currency: "AFN",
  id: "p1",
  lastSoldAt: daysAgo(2),
  name: "Tea",
  onHandQty: 50,
  salePrice: 150,
  sku: null,
  soldInWindow: 30,
  ...overrides,
});

describe("buildInventoryReportRow", () => {
  it("marks zero or negative stock as out and gives it no value", () => {
    const row = buildInventoryReportRow(baseRow({ onHandQty: -3 }), NOW);
    expect(row.status).toBe("out");
    expect(row.stockCostValue).toBe(0);
    expect(row.daysOfCover).toBe(0);
  });

  it("marks stock that runs out within 14 days as low", () => {
    // 30 sold in 30 days = 1 per day, 10 on hand = 10 days of cover.
    const row = buildInventoryReportRow(baseRow({ onHandQty: 10 }), NOW);
    expect(row.daysOfCover).toBe(10);
    expect(row.status).toBe("low");
  });

  it("marks old products with no sale in 90 days as slow", () => {
    const row = buildInventoryReportRow(
      baseRow({ lastSoldAt: daysAgo(120), soldInWindow: 0 }),
      NOW
    );
    expect(row.daysOfCover).toBeNull();
    expect(row.daysWithoutSale).toBe(120);
    expect(row.status).toBe("slow");
  });

  it("does not call a new product slow before it had 90 days to sell", () => {
    const row = buildInventoryReportRow(
      baseRow({ createdAt: daysAgo(20), lastSoldAt: null, soldInWindow: 0 }),
      NOW
    );
    expect(row.daysWithoutSale).toBe(20);
    expect(row.status).toBe("ok");
  });

  it("values stock at cost and at sale price", () => {
    const row = buildInventoryReportRow(baseRow({}), NOW);
    expect(row.status).toBe("ok");
    expect(row.stockCostValue).toBe(5000);
    expect(row.stockSaleValue).toBe(7500);
  });
});

describe("summarizeInventoryReport", () => {
  it("totals values, units and status counts", () => {
    const rows = [
      buildInventoryReportRow(baseRow({ id: "a" }), NOW),
      buildInventoryReportRow(baseRow({ id: "b", onHandQty: 0 }), NOW),
      buildInventoryReportRow(baseRow({ id: "c", onHandQty: 5 }), NOW),
    ];
    const summary = summarizeInventoryReport(rows);
    expect(summary.productCount).toBe(3);
    expect(summary.totalUnits).toBe(55);
    expect(summary.stockCostValue).toEqual({ AFN: 5500, USD: 0 });
    expect(summary.stockSaleValue).toEqual({ AFN: 8250, USD: 0 });
    expect(summary.potentialProfit).toEqual({ AFN: 2750, USD: 0 });
    expect(summary.statusCounts).toEqual({ low: 1, ok: 1, out: 1, slow: 0 });
  });

  it("never adds dollar stock to afghani stock", () => {
    const rows = [
      buildInventoryReportRow(baseRow({ id: "a", onHandQty: 2 }), NOW),
      buildInventoryReportRow(
        baseRow({
          costPrice: 3.4,
          currency: "USD",
          id: "b",
          onHandQty: 3,
          salePrice: 5.1,
        }),
        NOW
      ),
    ];
    const summary = summarizeInventoryReport(rows);
    expect(summary.stockCostValue).toEqual({ AFN: 200, USD: 10.2 });
    expect(summary.stockSaleValue).toEqual({ AFN: 300, USD: 15.3 });
    expect(summary.potentialProfit).toEqual({ AFN: 100, USD: 5.1 });
  });
});
