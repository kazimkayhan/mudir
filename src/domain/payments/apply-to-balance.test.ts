import { describe, expect, it } from "vitest";
import { convertMoney } from "@/domain/money/currency";
import { applyToBalance } from "@/domain/payments/apply-to-balance";

describe("applyToBalance", () => {
  it("applies a payment up to the balance", () => {
    expect(applyToBalance(40, 100, 0)).toBe(40);
    expect(applyToBalance(100, 100, 0)).toBe(100);
  });

  it("settles exactly when a dollar payment only overshoots by rounding", () => {
    // Balance 100 AFN paid with 1.43 $ at 70 = 100.10 AFN
    const converted = convertMoney(1.43, "USD", "AFN", 70);
    const tolerance = convertMoney(0.01, "USD", "AFN", 70);
    expect(applyToBalance(converted, 100, tolerance)).toBe(100);
  });

  it("refuses a payment larger than the balance", () => {
    expect(() => applyToBalance(150, 100, 0.7)).toThrow(
      "validation.paymentExceedsBalance"
    );
  });
});
