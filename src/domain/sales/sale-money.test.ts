import { describe, expect, it } from "vitest";
import {
  computeSaleMoney,
  coveringAmount,
  defaultSaleCurrency,
  saleNeedsUsdRate,
} from "@/domain/sales/sale-money";

describe("defaultSaleCurrency", () => {
  it("makes an all-dollar cart a dollar sale and anything else afghani", () => {
    expect(defaultSaleCurrency(["USD", "USD"])).toBe("USD");
    expect(defaultSaleCurrency(["USD", "AFN"])).toBe("AFN");
    expect(defaultSaleCurrency([])).toBe("AFN");
  });
});

describe("computeSaleMoney", () => {
  it("needs no rate for an all-afghani sale", () => {
    const input = {
      discount: 0,
      lines: [{ currency: "AFN" as const, quantity: 2, unitPrice: 210 }],
      payments: [{ amount: 500, currency: "AFN" as const }],
      saleCurrency: "AFN" as const,
      usdRate: null,
    };
    expect(saleNeedsUsdRate(input)).toBe(false);
    expect(computeSaleMoney(input)).toMatchObject({
      change: 80,
      changeAfn: 80,
      rateMissing: false,
      total: 420,
    });
  });

  it("needs the rate even for an all-dollar sale", () => {
    expect(
      computeSaleMoney({
        discount: 0,
        lines: [{ currency: "USD", quantity: 2, unitPrice: 21 }],
        payments: [{ amount: 42, currency: "USD" }],
        saleCurrency: "USD",
        usdRate: null,
      })
    ).toEqual({ rateMissing: true });
  });

  it("asks for the rate when afghani and dollars meet", () => {
    expect(
      computeSaleMoney({
        discount: 0,
        lines: [{ currency: "USD", quantity: 1, unitPrice: 21 }],
        payments: [{ amount: 1500, currency: "AFN" }],
        saleCurrency: "AFN",
        usdRate: null,
      })
    ).toEqual({ rateMissing: true });
  });

  it("converts dollar lines into an afghani sale and gives change in afghani", () => {
    const money = computeSaleMoney({
      discount: 10,
      lines: [
        { currency: "USD", quantity: 3, unitPrice: 3.4 },
        { currency: "AFN", quantity: 1, unitPrice: 100 },
      ],
      payments: [{ amount: 10, currency: "USD" }],
      saleCurrency: "AFN",
      usdRate: 70.35,
    });
    if (money.rateMissing) {
      throw new Error("rate given");
    }
    // 3.40 $ → 239.19 AFN; 3 × 239.19 + 100 − 10 = 807.57
    expect(money.lineUnitPrices).toEqual([239.19, 100]);
    expect(money.total).toBe(807.57);
    // $10 → 703.50 AFN, short by 104.07
    expect(money.applied).toBe(703.5);
    expect(money.balanceDue).toBe(104.07);
    expect(money.change).toBe(0);
  });

  it("treats a cent of conversion rounding as paid in full, not as change", () => {
    const money = computeSaleMoney({
      discount: 0,
      lines: [{ currency: "AFN", quantity: 1, unitPrice: 100 }],
      payments: [{ amount: 1.43, currency: "USD" }],
      saleCurrency: "AFN",
      usdRate: 70,
    });
    expect(money).toMatchObject({ applied: 100, balanceDue: 0, change: 0 });
  });

  it("gives real change from a dollar note on a dollar sale in afghani", () => {
    const money = computeSaleMoney({
      discount: 0,
      lines: [{ currency: "USD", quantity: 1, unitPrice: 42.5 }],
      payments: [{ amount: 50, currency: "USD" }],
      saleCurrency: "USD",
      usdRate: 70,
    });
    expect(money).toMatchObject({ change: 7.5, changeAfn: 525 });
  });
});

describe("coveringAmount", () => {
  it("rounds a foreign-currency payment up so it covers the balance", () => {
    // 100 AFN at 70 = 1.428… $ → 1.43 $
    expect(coveringAmount(100, "AFN", "USD", 70)).toBe(1.43);
    // 70.35 AFN at 70.35 = exactly 1 $
    expect(coveringAmount(70.35, "AFN", "USD", 70.35)).toBe(1);
    expect(coveringAmount(42, "USD", "USD", null)).toBe(42);
  });
});
