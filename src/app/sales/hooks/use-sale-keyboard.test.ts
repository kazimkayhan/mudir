import { describe, expect, it } from "vitest";
import {
  getSaleValidationKey,
  isSaleCompletionBlocked,
} from "@/app/sales/hooks/use-sale-keyboard";
import type { SaleMoney } from "@/domain/sales/sale-money";

/** Sale money for a total of 100 with `paid` handed over (sale currency). */
const money = (paid: number): SaleMoney => ({
  applied: Math.min(paid, 100),
  balanceDue: Math.max(0, 100 - paid),
  change: Math.max(0, paid - 100),
  changeAfn: Math.max(0, paid - 100),
  lineUnitPrices: [100],
  paymentAmounts: [paid],
  rateMissing: false,
  subtotal: 100,
  total: 100,
});

const input = (
  overrides: Partial<Parameters<typeof getSaleValidationKey>[0]>
) => ({
  allowOverpay: false,
  cartLength: 1,
  customerId: "",
  money: money(100),
  ...overrides,
});

describe("getSaleValidationKey", () => {
  it("requires cart items", () => {
    expect(getSaleValidationKey(input({ cartLength: 0 }))).toBe(
      "validation.cartEmpty"
    );
  });

  it("requires the dollar rate when dollars are involved", () => {
    expect(getSaleValidationKey(input({ money: { rateMissing: true } }))).toBe(
      "validation.exchangeRateRequired"
    );
  });

  it("requires customer when balance remains", () => {
    expect(getSaleValidationKey(input({ money: money(50) }))).toBe(
      "validation.customerRequiredForPartial"
    );
  });

  it("allows full payment without customer", () => {
    expect(getSaleValidationKey(input({}))).toBeNull();
  });

  it("allows partial payment with customer", () => {
    expect(
      getSaleValidationKey(input({ customerId: "cust-1", money: money(50) }))
    ).toBeNull();
  });

  it("blocks change when overpay is not allowed", () => {
    expect(
      getSaleValidationKey(input({ customerId: "cust-1", money: money(120) }))
    ).toBe("validation.paymentExceedsTotal");
  });

  it("allows change for a walk-in paying cash", () => {
    expect(
      getSaleValidationKey(input({ allowOverpay: true, money: money(120) }))
    ).toBeNull();
  });
});

describe("isSaleCompletionBlocked", () => {
  it("blocks when validation fails", () => {
    expect(isSaleCompletionBlocked(input({ cartLength: 0 }))).toBe(true);
  });
});
