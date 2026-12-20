import { describe, expect, it } from "vitest";
import type { CheckoutPaymentRow } from "@/domain/sales/checkout-payment";
import {
  capCheckoutPaymentAmount,
  checkoutAllowsOverpay,
  maxCheckoutPaymentForRow,
} from "@/domain/sales/checkout-payment";

const afnRows: CheckoutPaymentRow[] = [
  { amount: 40, currency: "AFN", key: "a", method: "cash" },
  { amount: 30, currency: "AFN", key: "b", method: "installment" },
];

const context = (
  paymentRows: CheckoutPaymentRow[],
  overrides: Partial<Parameters<typeof maxCheckoutPaymentForRow>[1]> = {}
) => ({
  allowOverpay: false,
  paymentRows,
  saleCurrency: "AFN" as const,
  total: 80,
  usdRate: null,
  ...overrides,
});

describe("checkout-payment", () => {
  it("allows change only for a walk-in paying all cash", () => {
    expect(checkoutAllowsOverpay("", [{ method: "cash" }])).toBe(true);
    expect(
      checkoutAllowsOverpay("", [{ method: "cash" }, { method: "cash" }])
    ).toBe(true);
    expect(checkoutAllowsOverpay("cust", [{ method: "cash" }])).toBe(false);
    expect(checkoutAllowsOverpay("", [{ method: "installment" }])).toBe(false);
    expect(checkoutAllowsOverpay("", [])).toBe(false);
  });

  it("caps a row to what is left of the total", () => {
    expect(capCheckoutPaymentAmount(100, "a", context(afnRows))).toBe(50);
    expect(
      capCheckoutPaymentAmount(
        100,
        "a",
        context(afnRows, { allowOverpay: true })
      )
    ).toBe(100);
    expect(maxCheckoutPaymentForRow("b", context(afnRows))).toBe(40);
  });

  it("caps a dollar row in dollars, rounded up to cover the rest", () => {
    const rows: CheckoutPaymentRow[] = [
      { amount: 1000, currency: "AFN", key: "a", method: "cash" },
      { amount: 0, currency: "USD", key: "b", method: "installment" },
    ];
    // 1,100 − 1,000 = 100 AFN left; at 70 that is 1.43 $
    expect(
      maxCheckoutPaymentForRow("b", context(rows, { total: 1100, usdRate: 70 }))
    ).toBe(1.43);
  });

  it("does not cap a dollar row before the rate is typed", () => {
    const rows: CheckoutPaymentRow[] = [
      { amount: 0, currency: "USD", key: "a", method: "installment" },
    ];
    expect(maxCheckoutPaymentForRow("a", context(rows))).toBeUndefined();
  });
});
