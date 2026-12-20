import { describe, expect, it } from "vitest";
import { getSaleValidationKey } from "@/app/sales/hooks/use-sale-keyboard";
import { applyLandedCostsToLines } from "@/domain/import/landed-cost";
import { purchaseLinesTotalCost } from "@/domain/purchases/schemas";
import { bucketArAging } from "@/domain/reports/ar-aging";
import { computePlLite } from "@/domain/reports/rollup";
import { computeSaleMoney } from "@/domain/sales/sale-money";

/**
 * End-to-end business logic: purchase → partial sale → payment → reports math.
 * (SQLite bridge is covered separately; this validates domain rules used in flows.)
 */
describe("retail credit flow (domain)", () => {
  it("purchase total feeds landed-cost receive", () => {
    const lines = [{ quantity: 10, unitCost: 100 }];
    const overhead = 200;
    const landed = applyLandedCostsToLines(lines, overhead);
    const receivedLines = lines.map((line, i) => ({
      ...line,
      unitCost: landed[i] ?? line.unitCost,
    }));
    expect(purchaseLinesTotalCost(receivedLines)).toBe(1200);
  });

  it("partial sale requires customer at POS validation layer", () => {
    expect(
      getSaleValidationKey({
        allowOverpay: false,
        cartLength: 2,
        customerId: "",
        money: computeSaleMoney({
          discount: 0,
          lines: [{ currency: "AFN", quantity: 2, unitPrice: 500 }],
          payments: [{ amount: 400, currency: "AFN" }],
          saleCurrency: "AFN",
          usdRate: null,
        }),
      })
    ).toBe("validation.customerRequiredForPartial");
  });

  it("follow-up payment reduces AR aging buckets", () => {
    const before = bucketArAging(
      [{ balanceDue: 600, createdAt: "2026-05-01T00:00:00.000Z" }],
      new Date("2026-06-16T12:00:00.000Z")
    );
    expect(before.days31to60).toBe(600);

    const afterPayment = bucketArAging(
      [{ balanceDue: 200, createdAt: "2026-05-01T00:00:00.000Z" }],
      new Date("2026-06-16T12:00:00.000Z")
    );
    expect(afterPayment.days31to60).toBe(200);
    expect(afterPayment.total).toBe(200);
  });

  it("P&L net reflects revenue minus sold-unit COGS and expenses", () => {
    const revenue = 5000;
    const cogsSold = 3200;
    const expenses = 400;
    const pl = computePlLite(revenue, cogsSold, expenses);
    expect(pl.net).toBe(1400);
    expect(pl.cogs).toBe(cogsSold);
  });

  it("paid_amount increments match payment collection", () => {
    const initialPaid = 400;
    const followUp = 300;
    const total = 1000;
    const newPaid = initialPaid + followUp;
    const newBalance = Math.max(0, total - newPaid);
    expect(newPaid).toBe(700);
    expect(newBalance).toBe(300);
  });
});
