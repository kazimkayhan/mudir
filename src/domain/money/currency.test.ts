import { describe, expect, it } from "vitest";
import {
  afnPerUnit,
  convertMoney,
  lineAmount,
  needsUsdRate,
  sumMoney,
  usdRateSchema,
} from "@/domain/money/currency";

describe("convertMoney", () => {
  it("converts dollars to afghani exactly to the cent", () => {
    expect(convertMoney(3.4, "USD", "AFN", 70.35)).toBe(239.19);
    expect(convertMoney(0.1, "USD", "AFN", 70.3333)).toBe(7.03);
    expect(convertMoney(1_000_000, "USD", "AFN", 70.3555)).toBe(70_355_500);
  });

  it("converts afghani to dollars, rounding half away from zero", () => {
    expect(convertMoney(100, "AFN", "USD", 70)).toBe(1.43);
    expect(convertMoney(35, "AFN", "USD", 70)).toBe(0.5);
    // 0.005 → 0.01
    expect(convertMoney(0.35, "AFN", "USD", 70)).toBe(0.01);
    expect(convertMoney(-100, "AFN", "USD", 70)).toBe(-1.43);
  });

  it("does not need a rate for the same currency", () => {
    expect(convertMoney(0.1 + 0.2, "AFN", "AFN", null)).toBe(0.3);
    expect(convertMoney(12.5, "USD", "USD", undefined)).toBe(12.5);
  });

  it("refuses to convert without a valid rate", () => {
    expect(() => convertMoney(10, "USD", "AFN", null)).toThrow(
      "validation.exchangeRateRequired"
    );
    expect(() => convertMoney(10, "USD", "AFN", 0)).toThrow(
      "validation.exchangeRateInvalid"
    );
  });
});

describe("money helpers", () => {
  it("sums without float noise", () => {
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6);
    expect(sumMoney([])).toBe(0);
  });

  it("multiplies quantity by unit price exactly", () => {
    expect(lineAmount(3, 0.1)).toBe(0.3);
    expect(lineAmount(7, 239.19)).toBe(1674.33);
  });

  it("gives the afghani-per-unit value for the exchange_rate column", () => {
    expect(afnPerUnit("AFN", null)).toBe(1);
    expect(afnPerUnit("USD", 70.5)).toBe(70.5);
  });

  it("needs a rate whenever dollars are involved", () => {
    expect(needsUsdRate(["AFN", "AFN"])).toBe(false);
    expect(needsUsdRate(["USD"])).toBe(true);
    expect(needsUsdRate(["USD", "AFN"])).toBe(true);
  });

  it("accepts rates with up to 4 decimals only", () => {
    expect(usdRateSchema.safeParse(70.3555).success).toBe(true);
    expect(usdRateSchema.safeParse(70.355_51).success).toBe(false);
    expect(usdRateSchema.safeParse(0).success).toBe(false);
  });
});
